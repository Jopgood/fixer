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
#[derive(Default)]
pub(super) struct KnownLinks {
    /// By path in the source's folder.
    pub rows: HashMap<PathBuf, LinkedRow>,
    /// Photos whose file isn't at their path, by hash: one that turns up again under another
    /// name has been moved.
    gone: HashMap<String, Astray>,
    /// The hashes of `gone` by `linked::file_stamp`.
    gone_stamps: HashMap<String, Vec<String>>,
}

struct Astray {
    /// In the vault.
    photo: PathBuf,
    /// In the source's folder, where its file last was.
    path: PathBuf,
}

impl KnownLinks {
    fn add_gone(&mut self, row: &LinkedRow, photo: PathBuf, path: PathBuf) {
        if let Some(stamp) = &row.file_stamp {
            self.gone_stamps.entry(stamp.clone()).or_default().push(row.hash.clone());
        }
        self.gone.insert(row.hash.clone(), Astray { photo, path });
    }

    /// The photo in the vault that a file with this content is of, if it's one that had gone.
    pub fn take_moved(&mut self, hash: &str) -> Option<PathBuf> {
        self.gone.remove(hash).map(|astray| astray.photo)
    }

    /// The same for an online-only file, whose content can't be read.
    pub fn take_moved_unread(&mut self, file: &Path) -> Option<PathBuf> {
        let hashes = self.gone_stamps.get(&linked::file_stamp(file))?;
        let there = hashes.iter().filter_map(|hash| Some((hash, self.gone.get(hash)?.path.as_path())));
        let hash = most_like(file, there)?.clone();
        self.take_moved(&hash)
    }
}

/// Which of the photos with the same stamp as `file` it is: the only one, or the only one with
/// its name. Frames of a burst can share a stamp.
fn most_like<'a, T>(file: &Path, same_stamp: impl Iterator<Item = (T, &'a Path)>) -> Option<T> {
    let (named, others): (Vec<_>, Vec<_>) =
        same_stamp.partition(|(_, path)| path.file_name() == file.file_name());
    let mut likely = if named.is_empty() { others } else { named };
    if likely.len() == 1 { likely.pop().map(|(photo, _)| photo) } else { None }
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
        let mut known = KnownLinks::default();
        // Photos whose file isn't at their path, or isn't the one last read there.
        let mut astray: HashMap<String, Vec<(String, PathBuf)>> = HashMap::new();
        let mut changed = Vec::new();
        for row in self.index.linked(&source.id)? {
            let photo = self.vault.path.join(&row.path);
            let Some((_, path)) = self.link(&photo) else { continue };
            let file = source.path.join(&path);
            let is_there = there.contains(path.as_path());
            if is_there && linked::is_unread(&row.hash) && linked::is_online_only(&file) {
                known.rows.insert(path, row);
                continue;
            }
            let stamp = is_there.then(|| linked::file_stamp(&file));
            if stamp.is_none() || stamp != row.file_stamp {
                if let Some(last_read) = &row.file_stamp {
                    astray.entry(last_read.clone()).or_default().push((row.hash.clone(), path.clone()));
                }
                match stamp {
                    Some(stamp) => changed.push((path.clone(), stamp)),
                    None if !linked::is_unread(&row.hash) => known.add_gone(&row, photo, path.clone()),
                    None => {}
                }
            }
            known.rows.insert(path, row);
        }
        if astray.is_empty() {
            return Ok(known);
        }
        let not_linked = there.iter().filter(|path| !known.rows.contains_key(**path));
        changed
            .extend(not_linked.map(|path| (path.to_path_buf(), linked::file_stamp(&source.path.join(path)))));
        let mut replaced = Vec::new();
        for (path, stamp) in changed {
            let others = astray.get(&stamp).into_iter().flatten().filter(|(_, other)| *other != path);
            if let Some(owner) = self.owner(&source.path.join(&path), others)? {
                replaced.extend([owner, path]);
            }
        }
        for path in replaced.into_iter().filter(|path| there.contains(path.as_path())) {
            let Some(row) = known.rows.remove(&path) else { continue };
            let photo = self.set_apart(source, &path, &row.hash, &there)?;
            if !linked::is_unread(&row.hash) {
                known.add_gone(&row, photo, path);
            }
        }
        Ok(known)
    }

    /// The path of the photo a file is of, among these, given by hash and path, that all have its
    /// stamp.
    fn owner<'a>(
        &self,
        file: &Path,
        photos: impl Iterator<Item = &'a (String, PathBuf)>,
    ) -> Result<Option<PathBuf>> {
        let photos: Vec<_> = photos.map(|(hash, path)| (hash, path.as_path())).collect();
        if photos.is_empty() {
            return Ok(None);
        }
        if linked::is_online_only(file) {
            return Ok(most_like(file, photos.into_iter().map(|(_, path)| (path.to_path_buf(), path))));
        }
        let hash = content_hash::of_file(file)?;
        Ok(photos.iter().find(|(known, _)| **known == hash).map(|(_, path)| path.to_path_buf()))
    }

    /// Free the path of a photo whose file another has replaced. It's missing until its
    /// own file turns up. Returns where it is now.
    fn set_apart(&self, source: &Source, path: &Path, hash: &str, there: &HashSet<&Path>) -> Result<PathBuf> {
        let _editing = self.lock_edits();
        let dir = linked::dir(&self.vault.path, &source.id);
        let stem = path.file_stem().unwrap_or_default().to_string_lossy();
        let ext = path.extension().unwrap_or_default().to_string_lossy();
        let id: String = content_hash::hex(hash).chars().take(8).collect();
        let free = (1..)
            .map(|n| if n == 1 { String::new() } else { format!("-{n}") })
            .map(|n| path.with_file_name(format!("{stem}-{id}{n}.{ext}")))
            .find(|path| !there.contains(path.as_path()) && !sidecar::path_for(&dir.join(path)).exists());
        let to = dir.join(free.unwrap_or_default());
        self.move_photo(&dir.join(path), &to, Original::Missing, None)?;
        Ok(to)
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
        } else if row.deleted {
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
        self.move_photo(from, &to, Original::of(file), size(file))
    }

    /// Give a linked photo another path in the vault. Edits are locked.
    fn move_photo(&self, from: &Path, to: &Path, original: Original, size: Option<i64>) -> Result<()> {
        linked::move_sidecar(&sidecar::path_for(from), &sidecar::path_for(to))?;
        let new_path = relative_path(&self.vault.path, to);
        self.index.moved(&relative_path(&self.vault.path, from), &new_path)?;
        self.reindex(to)?;
        self.index.set_original(&new_path, original, size)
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
        let mut before = String::new();
        self.update_sidecar(photo, |sidecar| {
            before = std::mem::replace(&mut sidecar.hash, hash.clone());
            sidecar.linked_file = Some(linked_file);
        })?;
        if !before.is_empty() && before != hash {
            self.keep_in_reviews(&before, &hash)?;
        }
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
            // The fixtures are all the same size, so only their times tell them apart.
            for (name, minutes) in [("01.jpg", 1), ("02.jpg", 2), ("03.jpg", 3)] {
                let taken =
                    std::time::UNIX_EPOCH + std::time::Duration::from_secs(1_700_000_000 + minutes * 60);
                fs::File::options().write(true).open(path.join(name)).unwrap().set_modified(taken).unwrap();
            }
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
    fn a_file_that_takes_the_name_of_a_deleted_one_keeps_its_photo() {
        let drive = Drive::new();
        drive.edit("01.jpg", Edit::Rating(1));
        drive.edit("02.jpg", Edit::Rating(2));
        let (first, second) = (drive.photo("01.jpg").id, drive.photo("02.jpg").id);
        fs::rename(drive.path.join("02.jpg"), drive.path.join("01.jpg")).unwrap();
        assert_eq!(drive.sync().imported, 0);
        let photo = drive.photo("/01.jpg");
        assert_eq!((photo.id, photo.rating, drive.original("/01.jpg")), (second, 2, Original::Here));
        let gone = drive.library.assets().unwrap().into_iter().find(|photo| photo.id == first).unwrap();
        assert_eq!((gone.rating, gone.original_filename.as_str()), (1, "01.jpg"));
        assert_eq!(gone.link.unwrap().original, Original::Missing);

        // Put back, it's the same photo again.
        fs::copy(fixture_file("01.jpg"), drive.path.join("back.jpg")).unwrap();
        drive.sync();
        assert_eq!((drive.photo("back.jpg").id, drive.library.assets().unwrap().len()), (first, 3));
    }

    #[test]
    fn files_that_swap_names_keep_their_photos() {
        let drive = Drive::new();
        drive.edit("01.jpg", Edit::Rating(1));
        drive.edit("02.jpg", Edit::Deleted(true));
        rename_all(&drive, &[("01.jpg", "x"), ("02.jpg", "01.jpg"), ("x", "02.jpg")]);
        assert_eq!(drive.sync().imported, 0);
        let (first, second) = (drive.photo("/01.jpg"), drive.photo("/02.jpg"));
        assert_eq!((first.rating, first.deleted_at.is_some()), (0, true));
        assert_eq!((second.rating, second.deleted_at.is_some()), (1, false));
        assert_eq!(drive.library.assets().unwrap().len(), 3);
    }

    #[test]
    fn a_renamed_file_keeps_its_photo_when_its_old_name_is_used_again() {
        for new_name in ["b.jpg", "02.jpg"] {
            let drive = Drive::new();
            drive.edit("01.jpg", Edit::Rating(5));
            let id = drive.photo("01.jpg").id;
            rename_all(&drive, &[("01.jpg", new_name)]);
            let other = [fs::read(fixture_file("01.jpg")).unwrap(), b"other".into()].concat();
            fs::write(drive.path.join("01.jpg"), other).unwrap();
            assert_eq!(drive.sync().imported, 1);
            let renamed = drive.photo(&format!("/{new_name}"));
            assert_eq!((renamed.id, renamed.rating), (id, 5));
            assert_eq!(drive.photo("/01.jpg").rating, 0);
            assert_eq!(drive.library.assets().unwrap().len(), 4);
        }
    }

    #[test]
    fn renumbered_files_keep_their_photos() {
        let drive = Drive::new();
        for (name, rating) in [("01.jpg", 1), ("02.jpg", 2), ("03.jpg", 3)] {
            drive.edit(name, Edit::Rating(rating));
        }
        rename_all(&drive, &[("03.jpg", "04.jpg"), ("02.jpg", "03.jpg"), ("01.jpg", "02.jpg")]);
        assert_eq!(drive.sync().imported, 0);
        let ratings = ["/02.jpg", "/03.jpg", "/04.jpg"].map(|name| drive.photo(name).rating);
        assert_eq!((ratings, drive.library.assets().unwrap().len()), ([1, 2, 3], 3));
        assert_eq!(drive.library.check_originals(&drive.source()).unwrap(), 0);
    }

    fn rename_all(drive: &Drive, names: &[(&str, &str)]) {
        for (from, to) in names {
            fs::rename(drive.path.join(from), drive.path.join(to)).unwrap();
        }
    }

    fn fixture_file(name: &str) -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/scans").join(name)
    }

    #[test]
    #[cfg(target_os = "macos")]
    fn an_online_only_file_that_moves_keeps_its_photo() {
        let drive = Drive::new();
        drive.edit("01.jpg", Edit::Rating(1));
        drive.edit("02.jpg", Edit::Rating(2));
        fs::create_dir(drive.path.join("Best")).unwrap();
        rename_all(&drive, &[("01.jpg", "Best/01.jpg"), ("02.jpg", "01.jpg")]);
        set_online_only(&drive.path.join("Best/01.jpg"), true);
        set_online_only(&drive.path.join("01.jpg"), true);
        assert_eq!(drive.sync().imported, 0);
        let moved = drive.photo("Best/01.jpg");
        assert_eq!((moved.rating, moved.thumb.is_some()), (1, true));
        assert_eq!(drive.original("Best/01.jpg"), Original::OnlineOnly);
        assert_eq!(drive.library.assets().unwrap().iter().filter(|photo| photo.rating == 2).count(), 1);
        assert_eq!(drive.library.assets().unwrap().len(), 3);
    }

    #[test]
    fn frames_that_share_a_stamp_are_told_apart_by_name() {
        let photos = [(1, Path::new("a.jpg")), (2, Path::new("Trip/b.jpg"))];
        assert_eq!(most_like(Path::new("Best/b.jpg"), photos.into_iter()), Some(2));
        assert_eq!(most_like(Path::new("c.jpg"), photos.into_iter()), None);
        assert_eq!(most_like(Path::new("c.jpg"), photos.into_iter().take(1)), Some(1));
    }

    #[test]
    fn a_photo_whose_original_is_missing_can_be_imported() {
        let drive = Drive::new();
        let backup = copy_fixture("scans", &drive.tmp.path().join("Backup"));
        fs::remove_file(drive.path.join("01.jpg")).unwrap();
        drive.sync();
        let report = drive.library.import(&backup, &ImportOptions::default(), |_, _| {}).unwrap();
        assert_eq!((report.imported, report.duplicates), (1, 2));
    }

    #[test]
    fn a_file_put_in_the_place_of_a_deleted_photos_is_not_deleted_unseen() {
        let drive = Drive::new();
        let file = drive.path.join("01.jpg");
        let id = drive.photo("01.jpg").id;
        drive.edit("01.jpg", Edit::Deleted(true));
        fs::write(&file, [fs::read(&file).unwrap(), b"another".into()].concat()).unwrap();
        let refused = drive.library.delete_original(id).unwrap();
        assert!(refused.failed[0].contains("changed since the last sync"));
        assert!(file.exists());

        assert_eq!(drive.sync().deleted, 1);
        let sidecar = sidecar::read(&drive.library.photo(id).unwrap()).unwrap().unwrap();
        assert_eq!(sidecar.hash, content_hash::of_file(&file).unwrap());
        assert_eq!(drive.library.delete_original(id).unwrap().deleted, 1);
        assert!(!file.exists());
    }

    #[test]
    fn a_changed_file_stays_in_its_review() {
        let drive = Drive::new();
        let id = drive.photo("01.jpg").id;
        drive.library.start_review(NewReview { ids: vec![id], ..Default::default() }).unwrap();
        let file = drive.path.join("01.jpg");
        fs::write(&file, [fs::read(&file).unwrap(), b"edited".into()].concat()).unwrap();
        drive.sync();
        assert_eq!(drive.library.open_reviews().unwrap()[0].ids, [id]);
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
    fn photos_already_in_the_vault_are_counted() {
        let drive = Drive::unsynced();
        let copy = copy_fixture("scans", &drive.tmp.path().join("Copy"));
        fs::remove_file(copy.join("03.jpg")).unwrap();
        drive.library.import(&copy, &ImportOptions::default(), |_, _| {}).unwrap();
        drive.sync();

        let count = || drive.library.count_copies(&drive.source().id).unwrap();
        assert_eq!(count(), 2);
        fs::remove_file(drive.path.join("02.jpg")).unwrap();
        assert_eq!(count(), 1);
        drive.edit("01.jpg", Edit::Deleted(true));
        assert_eq!(count(), 0);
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
