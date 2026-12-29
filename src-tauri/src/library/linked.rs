//! Photos a source leaves where they are: finding, reading and following their originals.
//! Nothing here downloads an online-only original except `download_original`.

use super::Library;
use super::import::{ImportReport, NewPhoto};
use crate::content_hash;
use crate::error::{Error, Result};
use crate::index::{Asset, LinkedRow};
use crate::media::{self, Kind};
use crate::vault::edit::Edit;
use crate::vault::linked::{self, Original};
use crate::vault::sidecar::{self, LinkedFile, Sidecar};
use crate::vault::source::Source;
use crate::vault::{FIXER_DIR, relative_path};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};

/// What a source has linked already, as a sync starts.
pub(super) struct KnownLinks {
    /// By path in the source's folder.
    pub rows: HashMap<PathBuf, LinkedRow>,
    /// Where the photos whose file has gone are in the vault, by hash: one that turns up
    /// again under another name has been moved.
    pub gone: HashMap<String, PathBuf>,
}

impl Library {
    /// The source that linked a photo and its path in that source's folder.
    pub(super) fn link(&self, photo: &Path) -> Option<(String, PathBuf)> {
        let relative = photo.strip_prefix(&self.vault.path).ok()?;
        linked::split(relative).map(|(source, path)| (source.to_string(), path.to_path_buf()))
    }

    /// The file a photo's picture is in, whether or not it can be read.
    pub(super) fn original(&self, photo: &Path) -> Result<PathBuf> {
        match self.link(photo) {
            Some((source, path)) => Ok(self.connected_source(&source)?.path.join(path)),
            None => Ok(photo.to_path_buf()),
        }
    }

    /// The same, for reading now.
    pub(super) fn readable(&self, photo: &Path) -> Result<PathBuf> {
        let original = self.original(photo)?;
        if self.link(photo).is_none() {
            return Ok(original);
        }
        match Original::of(&original) {
            Original::Here => Ok(original),
            Original::OnlineOnly => Err(Error::invalid("The original is online only. Download it first.")),
            Original::Missing => Err(missing(&original)),
        }
    }

    /// Something to see a photo in: for a linked one its preview, which is there when the
    /// original isn't.
    pub(super) fn image(&self, photo: &Path, hash: &str) -> Result<PathBuf> {
        match self.link(photo).and_then(|_| self.cache.find_preview(hash)) {
            Some(preview) => Ok(preview),
            None => self.readable(photo),
        }
    }

    /// Index the sidecars kept from when the folder was linked before.
    pub(super) fn index_linked(&self, source: &Source) -> Result<()> {
        let indexed: HashSet<_> = self.index.linked(&source.id)?.into_iter().map(|row| row.path).collect();
        let mut added = false;
        for xmp in linked::sidecars(&self.vault.path, &source.id)? {
            let photo = xmp.with_extension("");
            let path = relative_path(&self.vault.path, &photo);
            if media::kind(&photo) == Kind::Photo && !indexed.contains(&path) {
                self.reindex(&photo)?;
                added = true;
            }
        }
        if added {
            self.check_originals(source)?;
        }
        Ok(())
    }

    /// `photos` is everything in the source's folder.
    pub(super) fn known_links(&self, source: &Source, photos: &[PathBuf]) -> Result<KnownLinks> {
        let there: HashSet<_> =
            photos.iter().filter_map(|file| file.strip_prefix(&source.path).ok()).collect();
        let mut known = KnownLinks { rows: HashMap::new(), gone: HashMap::new() };
        for row in self.index.linked(&source.id)? {
            let photo = self.vault.path.join(&row.path);
            let Some((_, path)) = self.link(&photo) else { continue };
            if !there.contains(path.as_path()) && !linked::is_unread(&row.hash) {
                known.gone.insert(row.hash.clone(), photo);
            }
            known.rows.insert(path, row);
        }
        Ok(known)
    }

    /// Bring a photo that's already linked up to date with its file.
    pub(super) fn sync_link(
        &self,
        file: &Path,
        row: &LinkedRow,
        bring_back: bool,
        report: &mut ImportReport,
    ) {
        let photo = self.vault.path.join(&row.path);
        if row.deleted && !bring_back {
            report.deleted += 1;
            return;
        }
        if row.deleted {
            match self.update_sidecar(&photo, |s| s.apply(&Edit::Deleted(false))) {
                Ok(_) => report.restored += 1,
                Err(e) => return report.failed.push(format!("{}: {e}", file.display())),
            }
        } else {
            report.duplicates += 1;
        }
        if linked::is_online_only(file) {
            return;
        }
        let changed =
            linked::is_unread(&row.hash) || row.file_stamp.as_deref() != Some(&linked::file_stamp(file));
        if changed {
            if let Err(e) = self.read_linked(file, &photo) {
                report.failed.push(format!("{}: {e}", file.display()));
            }
        } else {
            self.make_preview(file, &row.hash);
        }
    }

    /// Follow a file that was moved or renamed inside its source's folder.
    pub(super) fn move_link(&self, from: &Path, file: &Path, source_id: &str, path: &Path) -> Result<()> {
        let _editing = self.lock_edits();
        let to = linked::dir(&self.vault.path, source_id).join(path);
        linked::move_sidecar(&sidecar::path_for(from), &sidecar::path_for(&to))?;
        let new_path = relative_path(&self.vault.path, &to);
        self.index.moved(&relative_path(&self.vault.path, from), &new_path)?;
        self.reindex(&to)?;
        self.index.set_original(&new_path, Original::of(file), size(file))
    }

    pub(super) fn link_in(&self, photo: NewPhoto, source: &Source, imported_at: &str) -> Result<()> {
        let file = &photo.path;
        let path =
            file.strip_prefix(&source.path).map_err(|_| Error::invalid("Not in the folder being linked."))?;
        let anchor = linked::dir(&self.vault.path, &source.id).join(path);
        let _editing = self.lock_edits();
        // Another Mac may have linked it since this sync began.
        if sidecar::read(&anchor)?.is_none() {
            let linked_file = (!linked::is_online_only(file)).then(|| linked_file(file));
            let sidecar = Sidecar {
                hash: photo.hash.clone(),
                original_filename: file.file_name().unwrap_or_default().to_string_lossy().into_owned(),
                imported_at: imported_at.to_string(),
                linked_file,
                ..Default::default()
            };
            fs::create_dir_all(anchor.parent().unwrap_or(&self.vault.path.join(FIXER_DIR)))?;
            sidecar::write(&anchor, &sidecar)?;
        }
        if !linked::is_online_only(file) {
            self.make_preview(file, &photo.hash);
        }
        self.reindex(&anchor)?;
        let path = relative_path(&self.vault.path, &anchor);
        self.index.set_original(&path, Original::of(file), size(file))
    }

    /// Look at where each of a source's originals is now. Returns how many had changed.
    pub fn check_originals(&self, source: &Source) -> Result<usize> {
        let mut changed = Vec::new();
        for row in self.index.linked(&source.id)? {
            let Some((_, path)) = self.link(&self.vault.path.join(&row.path)) else { continue };
            let file = source.path.join(path);
            let (original, size) = (Original::of(&file), size(&file));
            if original != row.original || (size.is_some() && size != row.size) {
                changed.push((row.path, original, size));
            }
        }
        // Unplugged by now, every file looks missing.
        if !source.path.is_dir() {
            return Ok(0);
        }
        for (path, original, size) in &changed {
            self.index.set_original(path, *original, *size)?;
        }
        Ok(changed.len())
    }

    /// Reading a file its cloud service keeps elsewhere is what downloads it.
    pub fn download_original(&self, id: i64) -> Result<Vec<Asset>> {
        let photo = self.photo(id)?;
        let file = self.original(&photo)?;
        if !file.exists() {
            return Err(missing(&file));
        }
        self.read_linked(&file, &photo)?;
        self.index.get(&[id], &self.cache)
    }

    /// Read an original in full and note what it says in the photo's sidecar.
    fn read_linked(&self, file: &Path, photo: &Path) -> Result<()> {
        let linked_file = linked_file(file);
        let hash = content_hash::of_file(file)?;
        self.make_preview(file, &hash);
        self.update_sidecar(photo, |sidecar| {
            sidecar.hash = hash;
            sidecar.linked_file = Some(linked_file);
        })?;
        let path = relative_path(&self.vault.path, photo);
        self.index.set_original(&path, Original::Here, size(file))
    }

    /// Made while the original is here, for when it isn't. A failure means a blank tile.
    fn make_preview(&self, file: &Path, hash: &str) {
        match self.cache.preview(file, hash) {
            Ok(preview) => self.cache.ensure_thumb(&preview, hash),
            Err(e) => eprintln!("{}: {e}", file.display()),
        }
    }
}

fn linked_file(file: &Path) -> LinkedFile {
    // Stamped before reading, so a change made during the read is caught next time.
    let stamp = linked::file_stamp(file);
    LinkedFile { stamp, info: media::read(file).unwrap_or_default() }
}

fn size(file: &Path) -> Option<i64> {
    fs::metadata(file).ok().and_then(|meta| meta.len().try_into().ok())
}

fn missing(file: &Path) -> Error {
    let name = file.file_name().unwrap_or_default().to_string_lossy();
    Error::invalid(format!("{name} is no longer in its folder."))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::test_support::*;
    use crate::library::{ImportOptions, NewReview};
    use crate::vault::recently_deleted::RecentlyDeleted;

    struct Drive {
        tmp: tempfile::TempDir,
        library: Library,
        path: PathBuf,
        id: String,
    }

    impl Drive {
        /// A linked folder of 01.jpg to 03.jpg.
        fn new() -> Drive {
            let drive = Drive::unsynced();
            assert_eq!(drive.sync().imported, 3);
            drive
        }

        fn unsynced() -> Drive {
            let (tmp, library) = new_library();
            let path = copy_fixture("scans", &tmp.path().join("Drive")).canonicalize().unwrap();
            let id = link(&library, &path);
            Drive { tmp, library, path, id }
        }

        fn sync(&self) -> ImportReport {
            let report = self.library.sync_source(&self.id, ImportOptions::default(), |_, _| {}).unwrap();
            assert_eq!(report.failed, Vec::<String>::new());
            report
        }

        fn unplug(&self) {
            fs::rename(&self.path, self.away()).unwrap();
        }

        fn plug_in(&self) {
            fs::rename(self.away(), &self.path).unwrap();
        }

        fn away(&self) -> PathBuf {
            self.tmp.path().join("Unplugged")
        }

        fn photo(&self, name: &str) -> Asset {
            let photos = self.library.assets().unwrap();
            photos.into_iter().find(|photo| photo.path.ends_with(name)).unwrap()
        }

        fn original(&self, name: &str) -> Original {
            self.photo(name).link.unwrap().original
        }

        fn edit(&self, name: &str, edit: Edit) {
            self.library.edit_assets(&[self.photo(name).id], &edit).unwrap();
        }

        fn source(&self) -> Source {
            self.library.sources().unwrap().into_iter().next().unwrap().source
        }
    }

    fn link(library: &Library, path: &Path) -> String {
        let source = Source { name: "Drive".into(), path: path.into(), linked: true, ..Default::default() };
        library.save_source(source).unwrap().source.id
    }

    #[cfg(target_os = "macos")]
    fn set_online_only(file: &Path, on: bool) {
        let flag = if on { "nodump" } else { "dump" };
        assert!(std::process::Command::new("chflags").arg(flag).arg(file).status().unwrap().success());
    }

    fn files(dir: &Path) -> Vec<(PathBuf, String)> {
        let mut files: Vec<_> = crate::vault::walk(dir).unwrap();
        files.sort();
        files.into_iter().map(|file| (file.clone(), content_hash::of_file(&file).unwrap())).collect()
    }

    #[test]
    fn linking_copies_nothing_and_leaves_the_folder_alone() {
        let drive = Drive::unsynced();
        let before = files(&drive.path);
        drive.sync();
        drive.edit("01.jpg", Edit::Rating(3));
        assert_eq!(files(&drive.path), before);
        let in_vault = crate::vault::walk(&drive.library.vault().path).unwrap();
        assert!(in_vault.iter().all(|file| media::kind(file) != Kind::Photo));
        assert_eq!(drive.photo("01.jpg").link.unwrap().path, "01.jpg");
        assert_eq!(drive.original("01.jpg"), Original::Here);
        assert_eq!((drive.sync().duplicates, drive.library.assets().unwrap().len()), (3, 3));
    }

    #[test]
    fn edits_and_a_rebuild_work_while_unplugged() {
        let mut drive = Drive::new();
        let size = drive.photo("01.jpg").width;
        drive.unplug();
        drive.edit("01.jpg", Edit::Rating(4));
        drive.library = reopen_without_index(&drive.tmp, drive.library);
        let photo = drive.photo("01.jpg");
        assert_eq!((photo.rating, photo.width), (4, size));
        assert_eq!(drive.library.assets().unwrap().len(), 3);
        assert!(!drive.library.sources().unwrap()[0].connected);
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn an_unplugged_photo_shows_its_preview_but_not_its_full_size() {
        let drive = Drive::new();
        drive.unplug();
        let photo = drive.photo("01.jpg");
        assert!(photo.thumb.is_some());
        assert!(drive.library.preview(photo.id).unwrap().exists());
        assert_eq!(
            drive.library.full_preview(photo.id).unwrap_err().to_string(),
            "“Drive” is not connected."
        );
        drive.plug_in();
        assert!(drive.library.full_preview(photo.id).unwrap().exists());
    }

    #[test]
    fn unplugging_does_not_mark_photos_missing() {
        let drive = Drive::new();
        let source = drive.source();
        drive.unplug();
        assert_eq!(drive.library.check_originals(&source).unwrap(), 0);
        drive.plug_in();
        fs::remove_file(drive.path.join("02.jpg")).unwrap();
        assert_eq!(drive.library.check_originals(&source).unwrap(), 1);
        assert_eq!((drive.original("01.jpg"), drive.original("02.jpg")), (Original::Here, Original::Missing));
    }

    #[test]
    fn a_moved_file_keeps_its_photo() {
        let drive = Drive::new();
        drive.edit("01.jpg", Edit::Rating(5));
        let id = drive.photo("01.jpg").id;
        fs::create_dir(drive.path.join("Best")).unwrap();
        fs::rename(drive.path.join("01.jpg"), drive.path.join("Best/one.jpg")).unwrap();
        assert_eq!(drive.sync().imported, 0);
        let photo = drive.photo("Best/one.jpg");
        assert_eq!((photo.id, photo.rating), (id, 5));
        assert_eq!(drive.original("one.jpg"), Original::Here);
        assert_eq!(drive.library.assets().unwrap().len(), 3);
    }

    #[test]
    fn a_changed_file_is_read_again() {
        let drive = Drive::new();
        drive.edit("01.jpg", Edit::Rating(5));
        let mut bytes = fs::read(drive.path.join("01.jpg")).unwrap();
        bytes.extend(b"edited");
        fs::write(drive.path.join("01.jpg"), bytes).unwrap();
        assert_eq!(drive.sync().imported, 0);
        let photo = drive.library.photo(drive.photo("01.jpg").id).unwrap();
        let sidecar = sidecar::read(&photo).unwrap().unwrap();
        assert_eq!(sidecar.hash, content_hash::of_file(&drive.path.join("01.jpg")).unwrap());
        assert_eq!(sidecar.rating, 5);
    }

    #[test]
    fn a_photo_already_in_the_vault_is_not_linked_too() {
        let drive = Drive::unsynced();
        let copy = copy_fixture("scans", &drive.tmp.path().join("Copy"));
        fs::remove_file(copy.join("03.jpg")).unwrap();
        drive.library.import(&copy, &ImportOptions::default(), |_, _| {}).unwrap();
        let report = drive.sync();
        assert_eq!((report.imported, report.duplicates), (1, 2));
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn an_online_only_photo_waits_to_be_downloaded() {
        let drive = Drive::unsynced();
        let file = drive.path.join("01.jpg");
        set_online_only(&file, true);
        assert_eq!(drive.sync().imported, 3);
        let photo = drive.photo("01.jpg");
        assert_eq!((drive.original("01.jpg"), photo.thumb, photo.width), (Original::OnlineOnly, None, None));
        assert!(drive.library.preview(photo.id).unwrap_err().to_string().contains("online only"));
        drive.edit("01.jpg", Edit::Rating(2));

        set_online_only(&file, false);
        let downloaded = drive.library.download_original(photo.id).unwrap().remove(0);
        assert_eq!((downloaded.id, downloaded.rating), (photo.id, 2));
        assert!(downloaded.thumb.is_some() && downloaded.width.is_some());
        assert_eq!(drive.original("01.jpg"), Original::Here);

        // Sent back to the cloud, it keeps its preview.
        set_online_only(&file, true);
        assert_eq!(drive.library.check_originals(&drive.source()).unwrap(), 1);
        assert_eq!(drive.original("01.jpg"), Original::OnlineOnly);
        assert!(drive.library.preview(photo.id).unwrap().exists());
        assert!(drive.library.full_preview(photo.id).is_err());
    }

    #[test]
    fn disconnecting_hides_photos_and_linking_again_brings_them_back() {
        let drive = Drive::new();
        drive.edit("01.jpg", Edit::Rating(4));
        let ids = vec![drive.photo("01.jpg").id];
        drive.library.start_review(NewReview { ids, ..Default::default() }).unwrap();
        assert!(!drive.library.new_folder(&drive.path).unwrap().was_linked);
        drive.library.remove_source(&drive.id, false).unwrap();
        assert!(drive.library.open_reviews().unwrap().is_empty());
        assert!(drive.library.new_folder(&drive.path).unwrap().was_linked);
        assert!(drive.library.assets().unwrap().is_empty());
        assert!(drive.library.sources().unwrap().is_empty());
        drive.library.sync(|_, _| {}).unwrap();
        assert!(drive.library.assets().unwrap().is_empty());

        assert_eq!(link(&drive.library, &drive.path), drive.id);
        assert_eq!(drive.photo("01.jpg").rating, 4);
        assert_eq!(drive.library.open_reviews().unwrap().len(), 1);
        assert_eq!(drive.sync().imported, 0);
    }

    #[test]
    fn erasing_forgets_the_photos_but_not_their_files() {
        let drive = Drive::new();
        drive.edit("01.jpg", Edit::Rating(4));
        let before = files(&drive.path);
        drive.library.remove_source(&drive.id, true).unwrap();
        assert!(drive.library.assets().unwrap().is_empty());
        assert_eq!(files(&drive.path), before);
        assert!(!linked::dir(&drive.library.vault().path, &drive.id).exists());

        assert_ne!(link(&drive.library, &drive.path), drive.id);
        assert!(drive.library.assets().unwrap().is_empty());
    }

    #[test]
    fn only_deleting_an_original_by_itself_touches_it() {
        let drive = Drive::new();
        let file = drive.path.join("01.jpg");
        let id = drive.photo("01.jpg").id;
        assert_eq!(drive.library.delete_original(id).unwrap().deleted, 0);
        drive.edit("01.jpg", Edit::Deleted(true));
        assert_eq!(drive.sync().deleted, 1);

        assert_eq!(drive.library.delete_for_good(&[id]).unwrap().deleted, 0);
        let photo = drive.library.photo(id).unwrap();
        let long_ago = |s: &mut Sidecar| s.deleted_at = "2020-01-01T00:00:00Z".into();
        drive.library.update_sidecar(&photo, long_ago).unwrap();
        let after_a_day = RecentlyDeleted { clear_after_days: std::num::NonZero::new(1) };
        drive.library.save_recently_deleted(&after_a_day).unwrap();
        drive.library.sync(|_, _| {}).unwrap();
        assert!(file.exists());

        drive.unplug();
        assert_eq!(drive.library.delete_original(id).unwrap().failed.len(), 1);
        drive.plug_in();
        assert_eq!(drive.library.delete_original(id).unwrap().deleted, 1);
        assert!(!file.exists());
        assert_eq!(drive.library.assets().unwrap().len(), 2);
    }

    #[test]
    fn a_conflict_copy_of_a_linked_sidecar_is_merged() {
        let drive = Drive::new();
        let photo = drive.library.photo(drive.photo("01.jpg").id).unwrap();
        let xmp = sidecar::path_for(&photo);
        let copy = xmp.with_file_name("01.jpg 2.xmp");
        fs::copy(&xmp, &copy).unwrap();
        let mut theirs = sidecar::read(&copy.with_extension("")).unwrap().unwrap();
        theirs.tags = vec!["harbour".into()];
        sidecar::write(&copy.with_extension(""), &theirs).unwrap();
        drive.library.sync(|_, _| {}).unwrap();
        assert_eq!(drive.photo("01.jpg").tags, ["harbour"]);
        assert!(!copy.exists());
        assert_eq!(drive.library.assets().unwrap().len(), 3);
    }
}
