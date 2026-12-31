//! Import photos from a folder: copy them into the vault under `YYYY/YYYY-MM-DD <name>/`,
//! keeping original names and subfolders, each copy verified by its hash. A photo
//! already in the vault is never imported twice, and the folder is never changed. A sync of
//! a linked source goes the same way, but links each photo (`linked.rs`) instead of copying it.

use super::Library;
use super::linked::KnownLinks;
use crate::content_hash;
use crate::dates;
use crate::error::{Error, Result};
use crate::index::{IndexRow, SourceFile};
use crate::media::{self, Kind};
use crate::vault::edit::Edit;
use crate::vault::history;
use crate::vault::sidecar::{self, Sidecar};
use crate::vault::source::{self, LeftOut, Source};
use crate::vault::{self, linked, relative_path, walk_while};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;

/// A file changed more recently than this may still be on its way into the folder.
pub const SETTLES_IN: Duration = Duration::from_secs(5);

/// How many photos are copied between updates to an import's record.
const SAVE_EVERY: usize = 100;

/// What to bring in from a folder. The default is every photo that's new to the vault.
#[derive(Deserialize, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ImportOptions {
    /// Makes this a sync of a source: its dates and left out photos apply, unless `photos`
    /// says exactly what to take, and the photos go into a folder for each day.
    pub source_id: Option<String>,
    /// Only these, relative to the folder.
    pub photos: Option<HashSet<PathBuf>>,
    /// Include photos deleted before, which are otherwise skipped.
    pub bring_back: bool,
    /// The same, but only for these, relative to the folder.
    pub bring_back_photos: HashSet<PathBuf>,
    /// Open a review of the photos copied in. A source has its own say.
    pub review: bool,
    /// Leave files that changed in the last few seconds.
    #[serde(skip)]
    pub settled_only: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ImportReport {
    pub imported: usize,
    pub duplicates: usize,
    /// Skipped: removed from the vault before, whether or not they're still in Recently Deleted.
    pub deleted: usize,
    /// Taken back out of Recently Deleted instead of copied again.
    pub restored: usize,
    /// Skipped by a source with dates: when they were taken isn't known.
    pub undated: usize,
    /// Skipped: Fixer doesn't catalogue video yet.
    pub videos: usize,
    pub other: usize,
    /// `<file>: <reason>` for each photo that couldn't be copied.
    pub failed: Vec<String>,
    /// Asked to stop before it had finished. What it had copied by then stays.
    pub stopped: bool,
    /// The review opened for what it copied.
    pub review: Option<String>,
    /// Stopped while it waited for another import, so it never began.
    #[serde(skip)]
    pub never_began: bool,
    /// Skipped by `settled_only`.
    #[serde(skip)]
    pub unsettled: usize,
}

impl ImportReport {
    /// Whether the vault is any different for it, or should have been.
    pub fn did_something(&self) -> bool {
        self.imported + self.restored + self.failed.len() > 0
    }
}

/// Where an import's photos come from.
struct Origin<'a> {
    folder: &'a Path,
    source: Option<&'a Source>,
    /// Only for a source with linked photos.
    known: Option<KnownLinks>,
}

pub(super) struct NewPhoto {
    pub path: PathBuf,
    pub hash: String,
    pub captured_at: Option<String>,
}

impl Library {
    /// Import from `folder`. `progress(done, total)` counts each photo twice: looked at, then
    /// copied.
    pub fn import(
        &self,
        folder: &Path,
        options: &ImportOptions,
        progress: impl Fn(usize, usize),
    ) -> Result<ImportReport> {
        let stopping = self.locks.stop_import.requested();
        let _busy = self.lock();
        if stopping() {
            return Ok(ImportReport { stopped: true, never_began: true, ..Default::default() });
        }
        let vault = self.vault.path.canonicalize()?;
        let folder = self.outside_vault(folder)?;
        let source = options.source_id.as_ref().map(|id| source::load(&vault, id)).transpose()?;

        let mut report = ImportReport::default();
        let mut photos = Vec::new();
        for file in walk_while(&folder, || !stopping())? {
            match media::kind(&file) {
                Kind::Photo => photos.push(file),
                Kind::Video => report.videos += 1,
                Kind::Other => report.other += 1,
            }
        }
        if stopping() {
            return Ok(ImportReport { stopped: true, ..Default::default() });
        }
        let link = source.as_ref().filter(|source| source.linked);
        if let Some(source) = &source {
            self.index_linked(source)?;
        }
        // One that copies can have photos it linked before.
        let has_links = match &source {
            Some(source) => source.linked || !self.index.linked(&source.id)?.is_empty(),
            None => false,
        };
        let known = match source.as_ref().filter(|_| has_links) {
            Some(source) => Some(self.known_links(source, &photos)?),
            None => None,
        };
        if let Some(chosen) = &options.photos {
            photos.retain(|file| file.strip_prefix(&folder).is_ok_and(|path| chosen.contains(path)));
        }
        let total = photos.len() * 2;
        let imported_at = self.new_import_time()?;
        let go_on = |done| {
            progress(done, total);
            !stopping()
        };
        let from = Origin { folder: &folder, source: source.as_ref(), known };
        let (new, latest) = self.find_new(photos, from, options, &mut report, go_on)?;

        let review = match &source {
            Some(source) => source.review.then(|| source.name.clone()),
            None => options.review.then(|| {
                let name = folder.file_name().unwrap_or(folder.as_os_str());
                name.to_string_lossy().into_owned()
            }),
        };
        let mut to = match &source {
            Some(source) => Folders::for_source(self, &vault, source)?,
            None => Folders::one(&vault, &folder, &new),
        };
        // Kept up to date as it goes: if the app quits halfway, the next sync has to know
        // which folders are its own.
        let record = history::new_import(&vault);
        let save = |import: &history::Import<ImportReport>| {
            // The photos are in whether or not this can be written, so failing is only logged.
            if let Err(e) = history::save_import(&record, import) {
                eprintln!("recording an import: {e}");
            }
        };
        let source_id = options.source_id.clone();
        let mut import = history::Import {
            imported_at,
            source: folder,
            source_id,
            folders: Vec::new(),
            latest: None,
            replaced_links: false,
            report,
        };
        let already = total - new.len();
        for (i, photo) in new.into_iter().enumerate() {
            if import.report.stopped || !go_on(already + i + 1) {
                import.report.stopped = true;
                break;
            }
            let label = photo.path.display().to_string();
            let mut new_folder = false;
            let dir = link.is_none().then(|| to.pick(&import.source, &photo));
            if let Some(dir) = &dir {
                let into = relative_path(&vault, dir);
                new_folder = !import.folders.contains(&into);
                if new_folder {
                    import.folders.push(into);
                }
            }
            if new_folder || i % SAVE_EVERY == 0 {
                save(&import);
            }
            let brought_in = match (link, dir) {
                (Some(source), _) => self.link_in(photo, source, &import.imported_at),
                (None, Some(dir)) => self.copy_in(photo, &import.source, &dir, &vault, &import.imported_at),
                (None, None) => unreachable!("a copied photo has a folder"),
            };
            match brought_in {
                Ok(()) => {
                    import.report.imported += 1;
                    // Tried again with the next photo if it can't be written.
                    if let (Some(name), None) = (&review, &import.report.review) {
                        match self.review_import(name.clone(), &import.imported_at) {
                            Ok(id) => import.report.review = Some(id),
                            Err(e) => eprintln!("opening a review of an import: {e}"),
                        }
                    }
                }
                Err(e) => import.report.failed.push(format!("{label}: {e}")),
            }
        }
        if let Some(source) = source.as_ref().filter(|_| has_links) {
            self.check_originals(source)?;
        }
        if !import.report.stopped {
            progress(total, total);
            import.latest = latest;
        }
        if import.report.did_something() || (source.is_none() && !import.report.stopped) {
            save(&import);
        }
        Ok(import.report)
    }

    /// Now, once no other import has the same second: a review finds an import's photos by it.
    fn new_import_time(&self) -> Result<String> {
        loop {
            let now = dates::timestamp();
            if !self.index.has_import(&now)? {
                return Ok(now);
            }
            std::thread::sleep(Duration::from_millis(50));
        }
    }

    /// Stop the import that's running, once it's done with the photo it's on, and wait until
    /// it has.
    pub fn stop_import(&self) {
        self.locks.stop_import.request();
        drop(self.lock());
    }

    /// `folder` with its real path, if photos can be imported from it.
    pub(super) fn outside_vault(&self, folder: &Path) -> Result<PathBuf> {
        let vault = self.vault.path.canonicalize()?;
        let folder = folder.canonicalize()?;
        if folder.starts_with(&vault) || vault.starts_with(&folder) {
            return Err(Error::invalid("Pick a folder outside the vault."));
        }
        Ok(folder)
    }

    /// Keep the photos that are wanted and not already in the vault or earlier in this batch.
    /// Also returns when the newest one looked at was taken.
    fn find_new(
        &self,
        photos: Vec<PathBuf>,
        from: Origin,
        options: &ImportOptions,
        report: &mut ImportReport,
        go_on: impl Fn(usize) -> bool,
    ) -> Result<(Vec<NewPhoto>, Option<String>)> {
        let Origin { folder, source, mut known } = from;
        let deleted_for_good = history::deleted_hashes(&self.vault.path)?;
        let rules = source.filter(|_| options.photos.is_none());
        let left_out: HashSet<&LeftOut> = rules.iter().flat_map(|source| &source.left_out).collect();
        let mut seen = HashSet::new();
        let mut latest = None;
        let mut new = Vec::new();
        for (i, file) in photos.into_iter().enumerate() {
            if !go_on(i + 1) {
                report.stopped = true;
                break;
            }
            let relative = file.strip_prefix(folder).unwrap_or(&file).to_path_buf();
            if options.settled_only && !has_settled(&file) {
                report.unsettled += 1;
                continue;
            }
            let bring_back = options.bring_back || options.bring_back_photos.contains(&relative);
            if let Some(row) = known.as_mut().and_then(|known| known.rows.remove(&relative)) {
                latest = latest.max(row.captured_at.clone());
                self.sync_link(&file, &row, bring_back, report);
                continue;
            }
            let source_id = source.map_or("", |source| &source.id);
            let follow = |photo: &Path, report: &mut ImportReport| {
                report.duplicates += 1;
                if let Err(e) = self.move_link(photo, &file, source_id, &relative) {
                    report.failed.push(format!("{}: {e}", file.display()));
                }
            };
            let online_only = source.is_some_and(|source| source.linked) && linked::is_online_only(&file);
            if online_only
                && let Some(photo) = known.as_mut().and_then(|known| known.take_moved_unread(&file))
            {
                follow(&photo, report);
                continue;
            }
            let read = self.read_source_file(&file, !online_only)?;
            let captured_at = read.captured_at.clone();
            if let Some(source) = rules {
                if !dates::in_range(captured_at.as_deref(), &source.from, &source.to) {
                    report.undated += usize::from(captured_at.is_none());
                    continue;
                }
                let unknown = online_only && left_out.iter().any(|photo| photo.path == relative);
                if LeftOut::has(&left_out, &relative, captured_at.as_deref()) || unknown {
                    continue;
                }
            }
            let hash = match (online_only, source, read.hash.is_none()) {
                (true, Some(source), true) => Ok(linked::unread_hash(&source.id, &relative)),
                _ => self.source_file_hash(&file, read),
            };
            let hash = match hash {
                Ok(hash) => hash,
                Err(e) => {
                    report.failed.push(format!("{}: {e}", file.display()));
                    continue;
                }
            };
            latest = latest.max(captured_at.clone());
            if let Some(photo) = known.as_mut().and_then(|known| known.take_moved(&hash)) {
                follow(&photo, report);
                continue;
            }
            // Asked for each photo, since one can be deleted while the rest are being hashed.
            let held = self.index.find_hash(&hash)?;
            if matches!(held, Some((_, false))) || !seen.insert(hash.clone()) {
                report.duplicates += 1;
                continue;
            }
            let restorable = held.map(|(path, _)| path);
            if !bring_back && (restorable.is_some() || deleted_for_good.contains(&hash)) {
                report.deleted += 1;
                continue;
            }
            if let Some(path) = restorable {
                let photo = self.vault.path.join(path);
                match self.update_sidecar(&photo, |s| s.apply(&Edit::Deleted(false))) {
                    Ok(_) => report.restored += 1,
                    Err(e) => report.failed.push(format!("{}: {e}", photo.display())),
                }
                continue;
            }
            new.push(NewPhoto { path: file, hash, captured_at });
        }
        Ok((new, latest))
    }

    /// What's known about a file outside the vault, reading it only if it's new or changed,
    /// and if that means downloading it, only with `download`.
    pub(super) fn read_source_file(&self, file: &Path, download: bool) -> Result<SourceFile> {
        let stamp = vault::stamp(file);
        if let Some(known) = self.index.source_file(&file.to_string_lossy(), &stamp)? {
            return Ok(known);
        }
        if !download && linked::is_online_only(file) {
            return Ok(SourceFile { stamp: String::new(), hash: None, captured_at: None });
        }
        Ok(match media::read(file) {
            Ok(info) => SourceFile { stamp, hash: None, captured_at: info.captured_at },
            // An empty stamp never matches, so it's read again next time.
            Err(_) => SourceFile { stamp: String::new(), hash: None, captured_at: None },
        })
    }

    fn source_file_hash(&self, file: &Path, read: SourceFile) -> Result<String> {
        if let Some(hash) = read.hash {
            return Ok(hash);
        }
        let hash = content_hash::of_file(file)?;
        let read = SourceFile { hash: Some(hash.clone()), ..read };
        self.index.save_source_files(&[(file.to_string_lossy().into_owned(), read)])?;
        Ok(hash)
    }

    /// Copy one photo to the same place under `dir` as it had under `source`, write its
    /// sidecar, make its thumbnail and index it.
    fn copy_in(
        &self,
        photo: NewPhoto,
        source: &Path,
        dir: &Path,
        vault: &Path,
        imported_at: &str,
    ) -> Result<()> {
        let relative = photo
            .path
            .strip_prefix(source)
            .map_err(|_| Error::invalid("Not in the folder being imported."))?;
        let dest = dir.join(relative);
        copy_verified(&photo.path, &dest, &photo.hash)?;
        let sidecar = Sidecar {
            hash: photo.hash,
            original_filename: photo.path.file_name().unwrap_or_default().to_string_lossy().into_owned(),
            imported_at: imported_at.to_string(),
            ..Default::default()
        };
        sidecar::write(&dest, &sidecar)?;
        self.cache.ensure_thumb(&dest, &sidecar.hash);
        let stamp = self.stamp(&dest);
        let info = media::read(&dest).unwrap_or_default();
        self.index.upsert(&IndexRow::new(relative_path(vault, &dest), sidecar, info, stamp))
    }
}

fn has_settled(file: &Path) -> bool {
    // A time in the future says nothing about when it was copied.
    vault::modified(file).and_then(|time| time.elapsed().ok()).is_none_or(|age| age >= SETTLES_IN)
}

/// Which folder in the vault each photo goes into.
pub(super) enum Folders {
    /// A one-off import makes one, dated by its earliest photo.
    One(PathBuf),
    /// A source can bring in weeks of photos at once, so each day has its own.
    PerDay {
        vault: PathBuf,
        name: String,
        /// Made by this source, so a later sync of the same day can add to them.
        ours: HashSet<PathBuf>,
    },
}

impl Folders {
    fn one(vault: &Path, folder: &Path, photos: &[NewPhoto]) -> Folders {
        let date = photos.iter().filter_map(NewPhoto::day).min().map_or_else(dates::today, String::from);
        let name = folder.file_name().unwrap_or_default().to_string_lossy();
        Folders::One(first_folder(vault, &date, &name, |dir| !dir.exists()))
    }

    pub(super) fn for_source(library: &Library, vault: &Path, source: &Source) -> Result<Folders> {
        let imports = history::imports::<serde::de::IgnoredAny>(&library.vault.path)?;
        let ours = imports
            .into_iter()
            .filter(|import| import.source_id.as_ref() == Some(&source.id))
            .flat_map(|import| import.folders)
            .map(|folder| vault.join(folder))
            .collect();
        let name = source.name.replace(['/', ':'], "-");
        Ok(Folders::PerDay { vault: vault.to_path_buf(), name, ours })
    }

    pub(super) fn pick(&mut self, source: &Path, photo: &NewPhoto) -> PathBuf {
        match self {
            Folders::One(dir) => dir.clone(),
            Folders::PerDay { vault, name, ours } => {
                let date = photo.day().map_or_else(dates::today, String::from);
                let relative = photo.path.strip_prefix(source).unwrap_or(&photo.path);
                let dir = first_folder(vault, &date, name, |dir| {
                    !dir.exists() || (ours.contains(dir) && !dir.join(relative).exists())
                });
                ours.insert(dir.clone());
                dir
            }
        }
    }
}

impl NewPhoto {
    fn day(&self) -> Option<&str> {
        self.captured_at.as_deref().and_then(|time| time.get(..10))
    }
}

/// `YYYY/<date> <name>`, or the first of that with ` 2`, ` 3`… that's `free`.
fn first_folder(vault: &Path, date: &str, name: &str, free: impl Fn(&Path) -> bool) -> PathBuf {
    let year = vault.join(&date[..4]);
    let name = format!("{date} {name}");
    let mut dir = year.join(&name);
    for n in 2.. {
        if free(&dir) {
            break;
        }
        dir = year.join(format!("{name} {n}"));
    }
    dir
}

/// Copy to a hidden temp name, check the copy's hash, then move it into place.
pub(super) fn copy_verified(source: &Path, dest: &Path, hash: &str) -> Result<()> {
    if dest.exists() {
        return Err(Error::invalid(format!("{} already exists", dest.display())));
    }
    let (Some(dir), Some(name)) = (dest.parent(), dest.file_name()) else {
        return Err(Error::invalid("Not a file path."));
    };
    fs::create_dir_all(dir)?;
    let partial = dir.join(format!(".{}.fixer-partial", name.to_string_lossy()));
    fs::copy(source, &partial)?;
    if content_hash::of_file(&partial)? != hash {
        // Our own partial copy, never a user's file.
        let _ = fs::remove_file(&partial);
        return Err(Error::invalid("copy did not match the original"));
    }
    fs::rename(&partial, dest)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::ImportOptions;
    use crate::content_hash;
    use crate::library::test_support::*;
    use crate::vault::edit::Edit;
    use crate::vault::files;
    use crate::vault::review::Decision;
    use crate::vault::sidecar::{self, Sidecar};
    use crate::vault::suggestion::{Status, Suggestion};
    use crate::vault::walk;
    use std::fs;
    use std::path::Path;

    #[test]
    fn copies_verifies_and_dedupes() {
        let (tmp, library) = new_library();
        let source = copy_fixture("source", &tmp.path().join("Press night"));
        let report = library.import(&source, &ImportOptions::default(), |_, _| {}).unwrap();

        // a.jpg and a-copy.jpg are the same file: one is imported, one is a duplicate.
        assert_eq!(
            (report.imported, report.duplicates, report.videos, report.other),
            (3, 1, 1, 1),
            "{report:?}"
        );
        assert!(report.failed.is_empty());
        let folder_name = library.assets().unwrap()[0].path.rsplit_once('/').unwrap().0.to_owned();
        let folder_name = folder_name.trim_end_matches("/roll");
        assert!(folder_name.ends_with(" Press night"), "{folder_name}");
        let folder = library.vault().path.join(folder_name);
        for name in ["b.jpg", "roll/c.jpg"] {
            let copy = folder.join(name);
            assert_eq!(fs::read(&copy).unwrap(), fs::read(source.join(name)).unwrap());
            let sidecar = sidecar::read(&copy).unwrap().unwrap();
            assert_eq!(sidecar.hash, content_hash::of_file(&copy).unwrap());
            assert_eq!(sidecar.original_filename, Path::new(name).file_name().unwrap().to_str().unwrap());
        }
        assert!(!folder.join("clip.mov").exists());
        assert!(!folder.join("notes.txt").exists());
        assert!(source.join("a.jpg").exists() && source.join("clip.mov").exists());
        assert_eq!(library.assets().unwrap().len(), 3);

        // Importing the same folder again brings nothing in and makes no new folder.
        let again = library.import(&source, &ImportOptions::default(), |_, _| {}).unwrap();
        assert_eq!((again.imported, again.duplicates), (0, 4));
        assert!(!library.vault().path.join(format!("{folder_name} 2")).exists());
    }

    #[test]
    fn deleted_photos_come_back_only_when_asked() {
        let (tmp, library) = new_library();
        let source = copy_fixture("scans", &tmp.path().join("scans"));
        library.import(&source, &ImportOptions::default(), |_, _| {}).unwrap();
        let ids: Vec<i64> = library.assets().unwrap().iter().map(|a| a.id).collect();
        library.edit_assets(&ids[..1], &Edit::Rating(4)).unwrap();
        library.edit_assets(&ids[..2], &Edit::Deleted(true)).unwrap();
        library.delete_for_good(&ids[1..2]).unwrap();

        let again = library.import(&source, &ImportOptions::default(), |_, _| {}).unwrap();
        assert_eq!((again.imported, again.deleted, again.duplicates), (0, 2, ids.len() - 2));
        let bring_back = ImportOptions { bring_back: true, ..Default::default() };
        let back = library.import(&source, &bring_back, |_, _| {}).unwrap();
        assert_eq!((back.imported, back.restored, back.deleted), (1, 1, 0));
        let assets = library.assets().unwrap();
        assert!(assets.len() == ids.len() && assets.iter().all(|a| a.deleted_at.is_none()));
        assert_eq!(assets.iter().find(|a| a.id == ids[0]).unwrap().rating, 4);
    }

    #[test]
    fn an_import_opens_a_review_of_only_the_photos_copied_in() {
        let (tmp, library) = new_library();
        let source = copy_fixture("scans", &tmp.path().join("scans"));
        let first = ImportOptions { photos: Some(["01.jpg".into()].into()), ..Default::default() };
        library.import(&source, &first, |_, _| {}).unwrap();
        let old = library.assets().unwrap()[0].id;
        library.edit_assets(&[old], &Edit::Deleted(true)).unwrap();

        let options = ImportOptions { review: true, bring_back: true, ..Default::default() };
        let report = library.import(&source, &options, |_, _| {}).unwrap();
        assert_eq!(report.restored, 1);
        let new: Vec<i64> = library.assets().unwrap().iter().map(|a| a.id).filter(|&id| id != old).collect();
        assert_eq!(new.len(), 2);
        library.edit_assets(&new[..1], &Edit::Review(Decision::Removed)).unwrap();

        library.rebuild().unwrap();
        let review = library.open_reviews().unwrap().remove(0);
        assert_eq!(report.review.as_ref(), Some(&review.id));
        let photos = library.assets().unwrap();
        let in_review: Vec<_> = photos.iter().filter(|a| review.ids.contains(&a.id)).collect();
        assert_eq!((review.name.as_str(), in_review.len()), ("scans", 2));
        assert!(in_review.iter().all(|a| a.original_filename != "01.jpg"));
        let mut decided: Vec<_> = in_review
            .iter()
            .map(|a| (a.review.as_deref(), a.reviewed_at.is_some(), a.deleted_at.is_some()))
            .collect();
        decided.sort();
        assert_eq!(decided, [(None, false, false), (Some("reviewed"), true, true)]);
    }

    #[test]
    fn a_review_that_cant_be_saved_is_tried_again_with_the_next_photo() {
        let (tmp, library) = new_library();
        let source = copy_fixture("scans", &tmp.path().join("scans"));
        let reviews = library.vault().path.join(".fixer/reviews");
        fs::write(&reviews, "in the way").unwrap();
        let options = ImportOptions { review: true, ..Default::default() };
        let report = library
            .import(&source, &options, |done, total| {
                // The second of the three, once all of them have been read.
                if done == total / 2 + 2 {
                    fs::remove_file(&reviews).unwrap();
                }
            })
            .unwrap();
        assert_eq!(report.imported, 3);
        let open = library.open_reviews().unwrap();
        assert_eq!((open.len(), open[0].ids.len()), (1, 3));
        assert_eq!(report.review.as_ref(), Some(&open[0].id));
    }

    #[test]
    fn a_photo_deleted_while_an_import_reads_is_not_copied_again() {
        let (tmp, library) = new_library();
        let source = copy_fixture("scans", &tmp.path().join("scans"));
        library.import(&source, &ImportOptions::default(), |_, _| {}).unwrap();
        let ids: Vec<i64> = library.assets().unwrap().iter().map(|a| a.id).collect();

        let delete_all = |done, _| {
            if done == 1 {
                library.edit_assets(&ids, &Edit::Deleted(true)).unwrap();
            }
        };
        let again = library.import(&source, &ImportOptions::default(), delete_all).unwrap();
        assert_eq!((again.imported, again.deleted), (0, ids.len()));
    }

    #[test]
    fn every_import_is_recorded() {
        let (tmp, library) = new_library();
        let source = copy_fixture("scans", &tmp.path().join("scans"));
        let records = || {
            let dir = library.vault().path.join(".fixer/imports");
            files::read_json_dir::<serde_json::Value>(&dir).unwrap()
        };
        library.import(&source, &ImportOptions::default(), |_, _| {}).unwrap();
        let asset = library.assets().unwrap().remove(0);
        let sidecar = sidecar::read(&library.vault().path.join(&asset.path)).unwrap().unwrap();
        let first = records().remove(0);
        assert_eq!(first["importedAt"], sidecar.imported_at);
        assert_eq!(first["source"], source.canonicalize().unwrap().to_str().unwrap());
        assert!(asset.path.starts_with(first["folders"][0].as_str().unwrap()));
        assert_eq!((&first["imported"], &first["failed"]), (&3.into(), &serde_json::json!([])));

        library.import(&source, &ImportOptions::default(), |_, _| {}).unwrap();
        let empty = records().into_iter().find(|record| record["imported"] == 0).unwrap();
        assert_eq!((&empty["folders"], &empty["duplicates"]), (&serde_json::json!([]), &3.into()));
    }

    /// ImageIO reads the EXIF and makes the thumbnails, so this only runs on a Mac.
    #[cfg(target_os = "macos")]
    #[test]
    fn reads_exif_and_makes_thumbnails() {
        let (tmp, library) = new_library();
        let source = copy_fixture("source", &tmp.path().join("Press night"));
        library.import(&source, &ImportOptions::default(), |_, _| {}).unwrap();
        // The earliest capture date in the batch (b.jpg, 18 Oct) names the folder.
        let assets = library.assets().unwrap();
        assert!(assets.iter().all(|a| a.path.starts_with("2026/2026-10-18 Press night/")));
        assert!(assets.iter().all(|a| a.thumb.is_some()));
        let b = assets.iter().find(|a| a.original_filename == "b.jpg").unwrap();
        assert_eq!(b.camera.as_deref(), Some("Canon EOS R6"));
        assert_eq!(b.lens.as_deref(), Some("RF35mm F1.8"));
        assert_eq!(b.captured_at.as_deref(), Some("2026-10-18T09:00:00"));
        assert_eq!((b.width, b.height), (Some(48), Some(64)));
    }

    #[test]
    fn refuses_folders_inside_the_vault() {
        let (_tmp, library) = new_library();
        let vault = library.vault().path.clone();
        assert!(library.import(&vault, &ImportOptions::default(), |_, _| {}).is_err());
        assert!(library.import(&vault.join(".fixer"), &ImportOptions::default(), |_, _| {}).is_err());
    }

    #[test]
    fn rebuild_from_vault_alone() {
        let (tmp, library) = new_library();
        let source = copy_fixture("source", &tmp.path().join("Press night"));
        library.import(&source, &ImportOptions::default(), |_, _| {}).unwrap();
        let before = library.assets().unwrap();
        // Change one photo the way the app does: sidecar first.
        let b = before.iter().find(|a| a.original_filename == "b.jpg").unwrap();
        let photo = library.vault().path.join(&b.path);
        let suggestion = |value: &str, status: Status| Suggestion {
            value: value.into(),
            confidence: 0.7,
            status,
            ..Default::default()
        };
        let changed = Sidecar {
            favorite: true,
            rating: 3,
            title: "Curtain call".into(),
            tags: vec!["Places|Boston".into()],
            collections: vec!["5d0c3b5e-0000-4000-8000-000000000000".into()],
            suggestions: vec![suggestion("dusk", Status::Suggested), suggestion("crowd", Status::Rejected)],
            ..sidecar::read(&photo).unwrap().unwrap()
        };
        sidecar::write(&photo, &changed).unwrap();

        // Lose the whole index folder, database and thumbnails included.
        let library = reopen_without_index(&tmp, library);
        let after = library.assets().unwrap();
        let key = |a: &crate::index::Asset| {
            (
                a.path.clone(),
                a.original_filename.clone(),
                a.captured_at.clone(),
                a.camera.clone(),
                a.thumb.is_some(),
            )
        };
        let (mut b_keys, mut a_keys): (Vec<_>, Vec<_>) =
            (before.iter().map(key).collect(), after.iter().map(key).collect());
        b_keys.sort();
        a_keys.sort();
        assert_eq!(a_keys, b_keys);

        let b = after.iter().find(|a| a.original_filename == "b.jpg").unwrap();
        assert!(b.favorite);
        assert_eq!(
            (b.rating, b.title.as_deref(), b.tags.clone()),
            (3, Some("Curtain call"), vec!["Places|Boston".to_string()])
        );
        assert_eq!(b.collections, ["5d0c3b5e-0000-4000-8000-000000000000"]);
        // Only the waiting suggestion is listed; the rejected one stays in the sidecar.
        assert_eq!(b.suggestions.iter().map(|s| s.value.as_str()).collect::<Vec<_>>(), ["dusk"]);
        assert_eq!(sidecar::read(&photo).unwrap().unwrap().suggestions.len(), 2);
        // Rebuilding writes nothing into the vault: only photos, sidecars and .fixer/.
        for file in walk(&library.vault().path).unwrap() {
            let name = file.to_string_lossy();
            assert!(name.ends_with(".jpg") || name.ends_with(".jpg.xmp"), "{name}");
        }
    }
}
