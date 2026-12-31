//! Looking through a folder before importing from it, and syncing the sources kept in the
//! vault.

use super::{ImportOptions, ImportReport, Library};
use crate::dates;
use crate::error::{Error, Result};
use crate::index::{ByNameAndTime, SourceFile};
use crate::media::{self, Kind};
use crate::trash;
use crate::vault::history;
use crate::vault::source::{self, Source};
use crate::vault::{self, linked, relative_path, walk_while};
use serde::Serialize;
use std::cmp::Reverse;
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{MutexGuard, PoisonError};

/// How many files are read between saves, so a scan that's cut short isn't all lost.
const SAVE_EVERY: usize = 200;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SourceState {
    #[serde(flatten)]
    pub source: Source,
    /// Its folder is there to sync from.
    pub connected: bool,
    /// It's syncing by itself now.
    pub syncing: bool,
    /// On a camera's card, whose photos are always copied.
    pub memory_card: bool,
}

/// One time a source brought photos in.
pub type Sync = history::Import<ImportReport>;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderScan {
    pub path: PathBuf,
    pub name: String,
    pub photos: Vec<FolderPhoto>,
    pub videos: usize,
    /// When the newest photo in the last import from here was taken.
    pub last_import: Option<String>,
    /// It was linked before, and linking it again brings back its tags and ratings.
    pub was_linked: bool,
    pub memory_card: bool,
}

/// What decides how a folder can be added as a source.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NewFolder {
    pub was_linked: bool,
    pub memory_card: bool,
}

#[derive(Serialize)]
pub struct SourcePreview {
    pub photos: Vec<FolderPhoto>,
    /// There are others after these.
    pub more: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderPhoto {
    /// Relative to the folder.
    pub path: String,
    pub taken_at: Option<String>,
    pub status: PhotoStatus,
    /// In bytes.
    pub size: u64,
    pub online_only: bool,
}

#[derive(Serialize, Clone, Copy, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum PhotoStatus {
    New,
    InVault,
    RecentlyDeleted,
    DeletedForGood,
}

impl Library {
    /// The photos in `folder` and which of them the vault has or had, without reading any
    /// file whole. One seen by an import before is known by its hash. Any other is taken to be
    /// in the vault when the name, time and size all match, and is new if not: importing it
    /// still checks the hash. One that's online only isn't downloaded, so is new unless its
    /// hash is known.
    pub fn scan_folder(&self, folder: &Path, progress: impl Fn(usize, usize)) -> Result<FolderScan> {
        let stopping = self.locks.stop_scan.requested();
        let folder = self.outside_vault(folder)?;
        let (mut files, mut videos) = (Vec::new(), 0);
        for file in walk_while(&folder, || !stopping())? {
            match media::kind(&file) {
                Kind::Photo => files.push(file),
                Kind::Video => videos += 1,
                Kind::Other => {}
            }
        }
        let mut photos = Vec::with_capacity(files.len());
        self.look_through(&folder, &files, stopping, progress, |photo| {
            photos.push(photo);
            true
        })?;
        let imports = history::imports::<serde::de::IgnoredAny>(&self.vault.path)?;
        let last_import = imports.into_iter().filter(|i| i.source == folder).filter_map(|i| i.latest).max();
        let name = folder.file_name().unwrap_or_default().to_string_lossy().into_owned();
        let was_linked = source::was_linked(&self.vault.path, &folder)?;
        let memory_card = linked::is_on_memory_card(&folder);
        Ok(FolderScan { path: folder, name, photos, videos, last_import, was_linked, memory_card })
    }

    /// The parts of `scan_folder` known without looking at the photos.
    pub fn new_folder(&self, folder: &Path) -> Result<NewFolder> {
        let folder = self.outside_vault(folder)?;
        Ok(NewFolder {
            was_linked: source::was_linked(&self.vault.path, &folder)?,
            memory_card: linked::is_on_memory_card(&folder),
        })
    }

    /// The first `count` photos a sync could bring in, looking at the newest files first and no
    /// further than it has to. The ones left out are among them.
    pub fn preview_source(
        &self,
        id: &str,
        count: usize,
        progress: impl Fn(usize, usize),
    ) -> Result<SourcePreview> {
        let stopping = self.locks.stop_scan.requested();
        let source = self.connected_source(id)?;
        let mut files = walk_while(&source.path, || !stopping())?;
        files.retain(|file| media::kind(file) == Kind::Photo);
        files.sort_by_cached_key(|file| Reverse(vault::modified(file)));
        let linked: HashSet<_> = self.index.linked(id)?.into_iter().map(|row| row.path).collect();
        let is_linked = |photo: &FolderPhoto| linked.contains(&(linked::prefix(id) + &photo.path));
        let mut photos = Vec::new();
        self.look_through(&source.path, &files, stopping, progress, |photo| {
            if photo.status == PhotoStatus::New
                && !is_linked(&photo)
                && dates::in_range(photo.taken_at.as_deref(), &source.from, &source.to)
            {
                photos.push(photo);
            }
            photos.len() <= count
        })?;
        let more = photos.len() > count;
        photos.truncate(count);
        Ok(SourcePreview { photos, more })
    }

    /// Gives `found` each of `files` until it returns false.
    fn look_through(
        &self,
        folder: &Path,
        files: &[PathBuf],
        stopping: impl Fn() -> bool,
        progress: impl Fn(usize, usize),
        mut found: impl FnMut(FolderPhoto) -> bool,
    ) -> Result<()> {
        let deleted_for_good = history::deleted_hashes(&self.vault.path)?;
        let in_vault = self.index.by_name_and_time()?;
        let (mut done, mut go_on) = (0, true);
        for batch in files.chunks(SAVE_EVERY) {
            let mut read = Vec::with_capacity(batch.len());
            for file in batch {
                if !go_on || stopping() {
                    break;
                }
                let known = self.read_source_file(file, false)?;
                let status = match &known.hash {
                    Some(hash) => match self.index.find_hash(hash)? {
                        Some((_, false)) => PhotoStatus::InVault,
                        Some((_, true)) => PhotoStatus::RecentlyDeleted,
                        None if deleted_for_good.contains(hash) => PhotoStatus::DeletedForGood,
                        None => PhotoStatus::New,
                    },
                    None => self.looks_like(file, &known, &in_vault),
                };
                go_on = found(FolderPhoto {
                    path: relative_path(folder, file),
                    taken_at: known.captured_at.clone(),
                    status,
                    size: fs::metadata(file).map_or(0, |meta| meta.len()),
                    online_only: linked::is_online_only(file),
                });
                read.push((file.to_string_lossy().into_owned(), known));
                done += 1;
                progress(done, files.len());
            }
            self.index.save_source_files(&read)?;
            if stopping() {
                return Err(Error::Stopped);
            }
            if !go_on {
                break;
            }
        }
        Ok(())
    }

    /// Stop reading folders for `scan_folder` and `preview_source`.
    pub fn stop_scan(&self) {
        self.locks.stop_scan.request();
    }

    fn looks_like(&self, file: &Path, read: &SourceFile, in_vault: &ByNameAndTime) -> PhotoStatus {
        let name = file.file_name().unwrap_or_default().to_string_lossy().into_owned();
        let same = read.captured_at.clone().and_then(|time| in_vault.get(&(name, time)));
        let size = |path: &Path| fs::metadata(path).map(|meta| meta.len()).ok();
        let wanted = size(file);
        let mut status = PhotoStatus::New;
        for (path, deleted) in same.into_iter().flatten() {
            let photo = self.original(&self.vault.path.join(path));
            if photo.is_ok_and(|photo| size(&photo) == wanted) {
                if !deleted {
                    return PhotoStatus::InVault;
                }
                status = PhotoStatus::RecentlyDeleted;
            }
        }
        status
    }

    /// A thumbnail of a photo outside the vault.
    pub fn folder_thumb(&self, photo: &Path) -> Result<PathBuf> {
        if linked::is_online_only(photo) {
            return Err(Error::invalid("This photo is online only."));
        }
        self.cache.folder_thumb(photo, &vault::stamp(photo))
    }

    pub fn sources(&self) -> Result<Vec<SourceState>> {
        let sources = source::load_all(&self.vault.path)?;
        Ok(sources.into_iter().map(|source| self.source_state(source)).collect())
    }

    pub fn save_source(&self, mut source: Source) -> Result<SourceState> {
        // One that isn't connected keeps the path it was saved with.
        if source.path.is_dir() {
            source.path = self.outside_vault(&source.path)?;
        }
        if source.linked && source.id.is_empty() && linked::is_on_memory_card(&source.path) {
            return Err(Error::invalid("Photos on memory cards are always copied."));
        }
        let source = {
            let _editing = self.lock_edits();
            source::save(&self.vault.path, source)?
        };
        self.index_linked(&source)?;
        Ok(self.source_state(source))
    }

    /// Change whether a source's photos are left where they are, from its next sync on.
    pub fn set_linked(&self, id: &str, linked: bool) -> Result<SourceState> {
        let _busy = self.lock();
        let source = source::load(&self.vault.path, id)?;
        if linked && linked::is_on_memory_card(&source.path) {
            return Err(Error::invalid("Photos on memory cards are always copied."));
        }
        let _editing = self.lock_edits();
        Ok(self.source_state(source::set_linked(&self.vault.path, id, linked)?))
    }

    /// Take a source out of Fixer. Photos it copied stay. Ones it linked go, and their
    /// sidecars are kept for when the folder is linked again. With `forget` those go to the Mac's
    /// Trash, and photos from it that were deleted can be imported again. The folder isn't touched.
    pub fn remove_source(&self, id: &str, forget: bool) -> Result<()> {
        let source = source::load(&self.vault.path, id)?;
        // Another Mac's sidecars may not be in the index yet.
        let has_links = source.linked || !linked::sidecars(&self.vault.path, id)?.is_empty();
        let _busy = has_links.then(|| self.lock());
        let _editing = self.lock_edits();
        let photos: Vec<_> = self.index.linked(id)?.into_iter().map(|row| row.path).collect();
        if forget {
            self.forget_deletions_from(id)?;
        }
        if forget || !has_links {
            let sidecars = linked::dir(&self.vault.path, id);
            if sidecars.exists() {
                trash::put(&sidecars)?;
            }
            source::remove(&self.vault.path, id)?;
        } else {
            source::save(&self.vault.path, Source { disconnected: true, ..source })?;
        }
        self.index.remove(&photos)
    }

    pub fn sync_source(
        &self,
        id: &str,
        options: ImportOptions,
        progress: impl Fn(usize, usize),
    ) -> Result<ImportReport> {
        let source = self.connected_source(id)?;
        self.import(&source.path, &ImportOptions { source_id: Some(source.id), ..options }, progress)
    }

    pub(super) fn connected_source(&self, id: &str) -> Result<Source> {
        let source = source::load(&self.vault.path, id)?;
        if !source.path.is_dir() {
            return Err(Error::invalid(format!("“{}” is not connected.", source.name)));
        }
        Ok(source)
    }

    fn source_state(&self, source: Source) -> SourceState {
        let syncing = self.syncing().as_ref() == Some(&source.id);
        SourceState {
            connected: source.path.is_dir(),
            syncing,
            memory_card: linked::is_on_memory_card(&source.path),
            source,
        }
    }

    pub fn set_syncing(&self, id: Option<&str>) {
        *self.syncing() = id.map(String::from);
    }

    fn syncing(&self) -> MutexGuard<'_, Option<String>> {
        self.locks.syncing.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// What a source has brought in, newest first, and the times its links were replaced with copies.
    pub fn syncs(&self, id: &str) -> Result<Vec<Sync>> {
        let mut syncs = history::imports::<ImportReport>(&self.vault.path)?;
        syncs.retain(|sync| sync.source_id.as_deref() == Some(id));
        Ok(syncs)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::test_support::*;
    use crate::vault::edit::Edit;
    use crate::vault::source::LeftOut;

    const TIMES: [&str; 3] = ["2026-12-24T14:20:33", "2026-12-26T10:00:00", "2026-12-26T18:30:00"];

    /// A card of three photos, 01.jpg to 03.jpg, taken at `TIMES`.
    fn new_card() -> (tempfile::TempDir, Library, PathBuf) {
        let (tmp, library) = new_library();
        let card = copy_fixture("scans", &tmp.path().join("CARD")).canonicalize().unwrap();
        for (i, time) in TIMES.iter().enumerate() {
            taken(&library, &card.join(format!("0{}.jpg", i + 1)), time);
        }
        (tmp, library, card)
    }

    /// Off a Mac there's no EXIF to read, so say when a file was taken as if it had been read.
    fn taken(library: &Library, file: &Path, time: &str) {
        let read = SourceFile { stamp: vault::stamp(file), hash: None, captured_at: Some(time.into()) };
        library.index.save_source_files(&[(file.to_string_lossy().into_owned(), read)]).unwrap();
    }

    fn keep(library: &Library, source: Source) -> String {
        library.save_source(source).unwrap().source.id
    }

    fn sync(library: &Library, id: &str) -> ImportReport {
        library.sync_source(id, ImportOptions::default(), |_, _| {}).unwrap()
    }

    fn paths(library: &Library) -> Vec<String> {
        let mut paths: Vec<String> = library.assets().unwrap().into_iter().map(|a| a.path).collect();
        paths.sort();
        paths
    }

    #[test]
    fn a_source_says_whether_a_sync_opens_a_review() {
        for review in [true, false] {
            let (_tmp, library, card) = new_card();
            let id = keep(&library, Source { name: "Card".into(), path: card, review, ..Default::default() });
            let options = ImportOptions { review: !review, ..Default::default() };
            library.sync_source(&id, options, |_, _| {}).unwrap();
            let assets = library.assets().unwrap();
            let reviews: Vec<_> =
                library.open_reviews().unwrap().into_iter().map(|r| (r.name, r.ids.len())).collect();
            assert_eq!(reviews, if review { vec![("Card".into(), assets.len())] } else { vec![] });
        }
    }

    #[test]
    fn a_sync_makes_a_folder_a_day_and_adds_to_its_own() {
        let (_tmp, library, card) = new_card();
        // Already there, and not this source's to add to.
        fs::create_dir_all(library.vault().path.join("2026/2026-12-24 R6: card")).unwrap();
        fs::create_dir_all(library.vault().path.join("2026/2026-12-24 R6- card")).unwrap();
        let id = keep(&library, Source { name: "R6: card".into(), path: card.clone(), ..Default::default() });
        assert_eq!(sync(&library, &id).imported, 3);
        let first = [
            "2026/2026-12-24 R6- card 2/01.jpg",
            "2026/2026-12-26 R6- card/02.jpg",
            "2026/2026-12-26 R6- card/03.jpg",
        ];
        assert_eq!(paths(&library), first);

        // Later the same day: a new photo joins the others, and one reusing a name doesn't
        // replace the photo that has it.
        fs::copy(fixtures("source/b.jpg"), card.join("04.jpg")).unwrap();
        fs::copy(fixtures("source/a.jpg"), card.join("02.jpg")).unwrap();
        taken(&library, &card.join("04.jpg"), "2026-12-26T20:00:00");
        taken(&library, &card.join("02.jpg"), "2026-12-26T21:00:00");
        let report = sync(&library, &id);
        assert_eq!((report.imported, report.duplicates), (2, 2));
        let all = paths(&library);
        assert!(all.contains(&"2026/2026-12-26 R6- card/04.jpg".into()), "{all:?}");
        assert!(all.contains(&"2026/2026-12-26 R6- card 2/02.jpg".into()), "{all:?}");

        // Emptying the card changes nothing in the vault, and a sync with nothing new isn't kept.
        assert_eq!(sync(&library, &id).imported, 0);
        fs::remove_dir_all(&card).unwrap();
        assert!(library.sync_source(&id, ImportOptions::default(), |_, _| {}).is_err());
        assert!(!library.sources().unwrap()[0].connected);
        assert_eq!(paths(&library), all);
        let syncs = library.syncs(&id).unwrap();
        assert_eq!(syncs.iter().map(|sync| sync.report.imported).sum::<usize>(), 5);
        assert_eq!(syncs.len(), 2);

        library.remove_source(&id, false).unwrap();
        assert_eq!(paths(&library), all);
    }

    #[test]
    fn a_sync_keeps_to_its_dates_and_skips_what_was_left_out() {
        let (_tmp, library, card) = new_card();
        fs::copy(fixtures("source/a.jpg"), card.join("undated.jpg")).unwrap();
        let left_out = vec![LeftOut { path: "02.jpg".into(), taken_at: Some(TIMES[1].into()) }];
        let source = Source {
            name: "Card".into(),
            path: card.clone(),
            from: "2026-12-26".into(),
            to: "2026-12-26T18:30".into(),
            left_out,
            ..Default::default()
        };
        let undated =
            library.read_source_file(&card.join("undated.jpg"), false).unwrap().captured_at.is_none();
        let id = keep(&library, source);
        let report = sync(&library, &id);
        assert_eq!((report.imported, report.undated), (1, usize::from(undated)));
        assert_eq!(paths(&library), ["2026/2026-12-26 Card/03.jpg"]);

        // Choosing photos by hand overrules both, and a new photo with the same name isn't
        // the one left out.
        let chosen = ImportOptions { photos: Some(["01.jpg".into()].into()), ..Default::default() };
        assert_eq!(library.sync_source(&id, chosen, |_, _| {}).unwrap().imported, 1);
        fs::copy(fixtures("source/b.jpg"), card.join("02.jpg")).unwrap();
        taken(&library, &card.join("02.jpg"), "2026-12-26T12:00:00");
        assert_eq!(sync(&library, &id).imported, 1);
    }

    #[test]
    fn a_photo_left_out_before_it_could_be_read_stays_out() {
        let (_tmp, library, card) = new_card();
        let left_out = vec![LeftOut { path: "02.jpg".into(), taken_at: None }];
        let id = keep(&library, Source { name: "Card".into(), path: card, left_out, ..Default::default() });
        assert_eq!(sync(&library, &id).imported, 2);
        assert!(!paths(&library).iter().any(|path| path.ends_with("02.jpg")));
    }

    #[test]
    fn a_scan_knows_what_the_vault_has_and_had() {
        let (_tmp, library, card) = new_card();
        let scan = || library.scan_folder(&card, |_, _| {}).unwrap();
        let statuses = || scan().photos.iter().map(|photo| photo.status).collect::<Vec<_>>();
        assert_eq!(statuses(), [PhotoStatus::New; 3]);
        assert_eq!((scan().name.as_str(), scan().last_import), ("CARD", None));

        library.import(&card, &ImportOptions::default(), |_, _| {}).unwrap();
        assert_eq!(statuses(), [PhotoStatus::InVault; 3]);
        assert_eq!(scan().last_import.as_deref(), Some(TIMES[2]));

        let id = |name: &str| {
            library.assets().unwrap().into_iter().find(|a| a.original_filename == name).unwrap().id
        };
        let (first, second) = (id("01.jpg"), id("02.jpg"));
        library.edit_assets(&[first, second], &Edit::Deleted(true)).unwrap();
        library.delete_for_good(&[second]).unwrap();
        assert_eq!(
            statuses(),
            [PhotoStatus::RecentlyDeleted, PhotoStatus::DeletedForGood, PhotoStatus::InVault]
        );

        // Only the one asked for comes back.
        let photos: std::collections::HashSet<PathBuf> = ["01.jpg".into(), "02.jpg".into()].into();
        let options = ImportOptions {
            photos: Some(photos),
            bring_back_photos: ["02.jpg".into()].into(),
            ..Default::default()
        };
        let report = library.import(&card, &options, |_, _| {}).unwrap();
        assert_eq!((report.imported, report.restored, report.deleted), (1, 0, 1));
    }

    #[test]
    fn a_preview_shows_the_newest_a_sync_could_bring_in_and_copies_nothing() {
        let (_tmp, library, card) = new_card();
        let now = std::time::SystemTime::now();
        for (name, time, age) in
            [("01.jpg", TIMES[0], 300), ("02.jpg", TIMES[1], 200), ("03.jpg", TIMES[2], 100)]
        {
            let file = fs::File::options().append(true).open(card.join(name)).unwrap();
            file.set_modified(now - std::time::Duration::from_secs(age)).unwrap();
            taken(&library, &card.join(name), time);
        }
        let source = Source { name: "Card".into(), path: card, ..Default::default() };
        let id = keep(&library, source.clone());
        let looked_at = std::cell::Cell::new(0);
        let preview = |count| {
            let preview = library.preview_source(&id, count, |done, _| looked_at.set(done)).unwrap();
            (preview.photos.into_iter().map(|photo| photo.path).collect::<Vec<_>>(), preview.more)
        };
        assert_eq!(preview(1), (vec!["03.jpg".into()], true));
        assert_eq!(looked_at.get(), 2);
        assert_eq!(preview(3), (vec!["03.jpg".into(), "02.jpg".into(), "01.jpg".into()], false));
        assert!(paths(&library).is_empty() && library.syncs(&id).unwrap().is_empty());

        // Left out photos stay, to be put back. Ones outside its dates don't show.
        let left_out = vec![LeftOut { path: "02.jpg".into(), taken_at: Some(TIMES[1].into()) }];
        keep(&library, Source { id: id.clone(), from: "2026-12-26".into(), left_out, ..source });
        assert_eq!(preview(3), (vec!["03.jpg".into(), "02.jpg".into()], false));
        assert_eq!(sync(&library, &id).imported, 1);
        assert_eq!(preview(3), (vec!["02.jpg".into()], false));
    }

    #[test]
    fn photos_still_being_copied_wait_for_a_later_sync() {
        let (_tmp, library, card) = new_card();
        let id = keep(&library, Source { name: "Card".into(), path: card.clone(), ..Default::default() });
        let hour_ago = std::time::SystemTime::now() - std::time::Duration::from_secs(3600);
        let file = fs::File::options().append(true).open(card.join("01.jpg")).unwrap();
        file.set_modified(hour_ago).unwrap();
        for name in ["02.jpg", "03.jpg"] {
            let file = fs::File::options().append(true).open(card.join(name)).unwrap();
            file.set_modified(std::time::SystemTime::now()).unwrap();
        }
        let options = ImportOptions { settled_only: true, ..Default::default() };
        let report = library.sync_source(&id, options, |_, _| {}).unwrap();
        assert_eq!((report.imported, report.unsettled), (1, 2));
    }

    #[test]
    fn a_vault_open_twice_imports_once() {
        let (tmp, library, card) = new_card();
        let id = keep(&library, Source { name: "Card".into(), path: card, ..Default::default() });
        let again = Library::open(library.vault().clone(), &tmp.path().join("index")).unwrap();
        std::thread::scope(|scope| {
            let second = std::cell::RefCell::new(None);
            let first = library.sync_source(&id, ImportOptions::default(), |done, _| {
                if done == 4 {
                    second.borrow_mut().get_or_insert_with(|| scope.spawn(|| sync(&again, &id)));
                    std::thread::sleep(std::time::Duration::from_millis(50));
                }
            });
            assert_eq!(first.unwrap().imported, 3);
            let second = second.into_inner().unwrap().join().unwrap();
            assert_eq!((second.imported, second.duplicates), (0, 3));
        });
        assert_eq!(paths(&library).len(), 3);
    }

    #[test]
    fn a_sync_cut_short_is_carried_on_in_the_same_folders() {
        let (_tmp, library, card) = new_card();
        let id = keep(&library, Source { name: "Card".into(), path: card.clone(), ..Default::default() });
        // Quits as the third photo is about to be copied: the second of its day.
        let quits = std::panic::AssertUnwindSafe(|| {
            library.sync_source(&id, ImportOptions::default(), |done, _| assert!(done < 6, "quit"))
        });
        assert!(std::panic::catch_unwind(quits).is_err());
        assert_eq!(library.syncs(&id).unwrap()[0].folders.len(), 2);
        // Its photos aren't all in, so what's left still counts as new since the last import.
        assert_eq!(library.scan_folder(&card, |_, _| {}).unwrap().last_import, None);

        assert_eq!(sync(&library, &id).imported, 1);
        let all =
            ["2026/2026-12-24 Card/01.jpg", "2026/2026-12-26 Card/02.jpg", "2026/2026-12-26 Card/03.jpg"];
        assert_eq!(paths(&library), all);
    }

    #[test]
    fn a_sync_cut_short_before_it_counted_a_photo_is_listed() {
        let (_tmp, library, card) = new_card();
        let id = keep(&library, Source { name: "Card".into(), path: card, ..Default::default() });
        let quits = std::panic::AssertUnwindSafe(|| {
            library.sync_source(&id, ImportOptions::default(), |done, _| assert!(done < 5, "quit"))
        });
        assert!(std::panic::catch_unwind(quits).is_err());
        let syncs = library.syncs(&id).unwrap();
        assert_eq!((syncs.len(), syncs[0].report.imported), (1, 0));
        assert_eq!(library.assets().unwrap()[0].imported_at, syncs[0].imported_at);
    }

    #[test]
    fn a_stopped_sync_keeps_what_it_copied_and_is_carried_on() {
        let (_tmp, library, card) = new_card();
        let id = keep(&library, Source { name: "Card".into(), path: card.clone(), ..Default::default() });
        let stop_at = |at| {
            let progress = |done, _| {
                if done == at {
                    library.locks.stop_import.request();
                }
            };
            library.sync_source(&id, ImportOptions::default(), progress).unwrap()
        };
        // Still looking: nothing is copied, and there's nothing to record.
        let report = stop_at(2);
        assert_eq!((report.imported, report.stopped), (0, true));
        assert!(library.syncs(&id).unwrap().is_empty());

        // As the third is about to be copied.
        let report = stop_at(6);
        assert_eq!((report.imported, report.stopped), (2, true));
        assert_eq!(library.syncs(&id).unwrap()[0].report.imported, 2);
        assert_eq!(library.scan_folder(&card, |_, _| {}).unwrap().last_import, None);

        let report = sync(&library, &id);
        assert_eq!((report.imported, report.duplicates, report.stopped), (1, 2, false));
        let all =
            ["2026/2026-12-24 Card/01.jpg", "2026/2026-12-26 Card/02.jpg", "2026/2026-12-26 Card/03.jpg"];
        assert_eq!(paths(&library), all);
    }

    #[test]
    fn a_sync_stopped_while_it_waited_says_it_never_began() {
        let (_tmp, library, card) = new_card();
        let id = keep(&library, Source { name: "Card".into(), path: card.clone(), ..Default::default() });
        let other = copy_fixture("source", &card.with_file_name("OTHER"));
        let waited = std::thread::scope(|scope| {
            let waiting = std::cell::OnceCell::new();
            let progress = |_, _| {
                waiting.get_or_init(|| {
                    let waiting = scope.spawn(|| sync(&library, &id));
                    std::thread::sleep(std::time::Duration::from_millis(300));
                    library.locks.stop_import.request();
                    waiting
                });
            };
            let running = library.import(&other, &ImportOptions::default(), progress).unwrap();
            assert!(running.stopped && !running.never_began);
            waiting.into_inner().unwrap().join().unwrap()
        });
        assert!(waited.stopped && waited.never_began);
        assert_eq!(sync(&library, &id).imported, 3);
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn a_stopped_scan_keeps_what_it_read() {
        let (_tmp, library, card) = new_card();
        let file = card.join("00.jpg");
        fs::copy(fixtures("source/a.jpg"), &file).unwrap();
        let stopped = library.scan_folder(&card, |done, _| {
            assert_eq!(done, 1);
            library.stop_scan();
        });
        assert!(matches!(stopped, Err(Error::Stopped)));
        assert!(library.index.source_file(&file.to_string_lossy(), &vault::stamp(&file)).unwrap().is_some());
        assert_eq!(library.scan_folder(&card, |_, _| {}).unwrap().photos.len(), 4);
    }

    #[test]
    fn a_photo_that_could_not_be_read_is_read_again() {
        let (_tmp, library, card) = new_card();
        let file = card.join("new.jpg");
        fs::write(&file, "not a photo yet").unwrap();
        library.scan_folder(&card, |_, _| {}).unwrap();
        let saved = library.index.source_file(&file.to_string_lossy(), &vault::stamp(&file)).unwrap();
        assert_eq!(saved, None);
    }

    #[test]
    fn a_source_with_no_links_can_be_removed_during_an_import() {
        let (_tmp, library, card) = new_card();
        let id = keep(&library, Source { name: "Card".into(), path: card.clone(), ..Default::default() });
        let other = copy_fixture("source", &card.with_file_name("OTHER"));
        let removed = std::cell::Cell::new(false);
        std::thread::scope(|scope| {
            let progress = |done, _| {
                if done == 1 {
                    let (sent, received) = std::sync::mpsc::channel();
                    let (library, id) = (&library, &id);
                    scope.spawn(move || sent.send(library.remove_source(id, false)));
                    let result = received.recv_timeout(std::time::Duration::from_secs(5));
                    removed.set(result.is_ok_and(|result| result.is_ok()));
                }
            };
            library.import(&other, &ImportOptions::default(), progress).unwrap();
        });
        assert!(removed.get(), "it waited for the import");
        assert!(library.sources().unwrap().is_empty());
    }

    #[test]
    fn a_source_must_be_outside_the_vault() {
        let (_tmp, library) = new_library();
        let path = library.vault().path.clone();
        assert!(library.save_source(Source { name: "Vault".into(), path, ..Default::default() }).is_err());
    }
}
