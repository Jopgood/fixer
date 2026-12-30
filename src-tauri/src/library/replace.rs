//! Linking photos the vault already has copies of, in place of those copies.

use super::Library;
use super::linked::{linked_file, size};
use crate::content_hash;
use crate::dates;
use crate::error::{Error, Result};
use crate::trash;
use crate::vault::linked::{self, Original};
use crate::vault::sidecar::{self, Sidecar};
use crate::vault::source::{self, LeftOut, Source};
use crate::vault::{self, relative_path, versions};
use serde::Serialize;
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

/// A source's photos that aren't linked because the vault has copies of them.
#[derive(Serialize, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Copies {
    pub count: usize,
    /// How many could be replaced now. An online-only original can't be compared with its copy.
    pub replaceable: usize,
    /// Bytes the replaceable ones take up in the vault.
    pub size: u64,
}

#[derive(Serialize, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct ReplaceReport {
    pub replaced: usize,
    /// Copies left where they are because they and their originals are no longer identical.
    pub kept: usize,
    /// `<file>: <reason>` for each copy that couldn't be replaced.
    pub failed: Vec<String>,
    pub stopped: bool,
}

struct Waiting {
    /// In the source's folder.
    file: PathBuf,
    hash: String,
}

enum Outcome {
    Replaced,
    Differs,
    /// The copy or its original has gone since the list was made.
    Gone,
}

impl Library {
    /// So far as the source's files have been read before.
    pub fn copies(&self, id: &str) -> Result<Copies> {
        let source = source::load(&self.vault.path, id)?;
        let mut copies = Copies::default();
        for Waiting { file, .. } in self.waiting(&source)? {
            copies.count += 1;
            if !linked::is_online_only(&file) {
                copies.replaceable += 1;
                copies.size += fs::metadata(&file).map_or(0, |meta| meta.len());
            }
        }
        Ok(copies)
    }

    /// Link a source's photos in place of the vault's copies, which go to the Mac's Trash. The
    /// photos keep their ids and everything in their sidecars. No deletion is recorded: the
    /// photos are still in the library.
    pub fn replace_copies(&self, id: &str, progress: impl Fn(usize, usize)) -> Result<ReplaceReport> {
        let stopping = self.locks.stop_import.requested();
        let _busy = self.lock();
        let source = self.connected_source(id)?;
        if !source.linked {
            return Err(Error::invalid(format!("“{}” is not a linked folder.", source.name)));
        }
        let mut waiting = self.waiting(&source)?;
        waiting.retain(|copy| !linked::is_online_only(&copy.file));
        let mut report = ReplaceReport::default();
        for (i, copy) in waiting.iter().enumerate() {
            if stopping() {
                report.stopped = true;
                break;
            }
            progress(i, waiting.len());
            match self.replace_copy(copy, &source) {
                Ok(Outcome::Replaced) => report.replaced += 1,
                Ok(Outcome::Differs) => report.kept += 1,
                Ok(Outcome::Gone) => {}
                Err(e) => {
                    self.connected_source(id)?;
                    report.failed.push(format!("{}: {e}", copy.file.display()));
                }
            }
        }
        Ok(report)
    }

    /// Those a sync would link, by the source's dates and left-out photos, if the vault had no
    /// copy. One for each photo, though the folder can have the same file twice.
    fn waiting(&self, source: &Source) -> Result<Vec<Waiting>> {
        let linked: HashSet<_> = self.index.linked(&source.id)?.into_iter().map(|row| row.path).collect();
        let left_out: HashSet<_> = source.left_out.iter().collect();
        let mut waiting = Vec::new();
        for (path, read) in self.index.copied_from(&source.path.to_string_lossy())? {
            let file = PathBuf::from(path);
            let relative = relative_path(&source.path, &file);
            let taken = read.captured_at.as_deref();
            if linked.contains(&(linked::prefix(&source.id) + &relative))
                || !dates::in_range(taken, &source.from, &source.to)
                || LeftOut::has(&left_out, Path::new(&relative), taken)
            {
                continue;
            }
            let Some(hash) = read.hash else { continue };
            if file.exists() && vault::stamp(&file) == read.stamp {
                waiting.push(Waiting { file, hash });
            }
        }
        waiting.sort_by_cached_key(|copy| (linked::is_online_only(&copy.file), copy.file.clone()));
        let mut seen = HashSet::new();
        waiting.retain(|copy| seen.insert(copy.hash.clone()));
        Ok(waiting)
    }

    fn replace_copy(&self, Waiting { file, hash }: &Waiting, source: &Source) -> Result<Outcome> {
        let Some(copy) = self.copy_of(hash)? else { return Ok(Outcome::Gone) };
        if Original::of(file) != Original::Here {
            return Ok(Outcome::Gone);
        }
        if file.canonicalize()?.starts_with(self.vault.path.canonicalize()?) {
            return Err(Error::invalid("The original is a link to a file in the vault."));
        }
        let path =
            file.strip_prefix(&source.path).map_err(|_| Error::invalid("Not in the linked folder."))?;
        let anchor = linked::dir(&self.vault.path, &source.id).join(path);

        let stamps = || (linked::file_stamp(file), vault::stamp(&copy));
        let before = stamps();
        let linked_file = linked_file(file);
        if content_hash::of_file(file)? != *hash || content_hash::of_file(&copy)? != *hash {
            return Ok(Outcome::Differs);
        }
        self.make_preview(file, hash);

        // Held until the copy has gone, so an edit can't write a sidecar for it.
        let _editing = self.lock_edits();
        let Some(sidecar) = sidecar::read(&copy)?.filter(|sidecar| sidecar.deleted_at.is_empty()) else {
            return Ok(Outcome::Gone);
        };
        if stamps() != before || sidecar.hash != *hash {
            return Ok(Outcome::Differs);
        }
        if !versions::unresolved(&sidecar::path_for(&copy)).is_empty() {
            return Err(Error::invalid("Another Mac changed this photo. Try again once iCloud has synced."));
        }
        let linked = Sidecar { linked_file: Some(linked_file), ..sidecar.clone() };
        let replaced = sidecar::write(&copy, &linked)
            .and_then(|()| self.move_photo(&copy, &anchor, Original::Here, size(file)))
            .and_then(|()| trash::put(&copy));
        if let Err(e) = replaced {
            self.put_back(&copy, &anchor, &sidecar)?;
            return Err(e);
        }
        Ok(Outcome::Replaced)
    }

    /// The vault's own copy of a photo, if it isn't in Recently Deleted.
    fn copy_of(&self, hash: &str) -> Result<Option<PathBuf>> {
        for path in self.index.paths_with_hash(hash)? {
            let photo = self.vault.path.join(path);
            if self.link(&photo).is_none()
                && photo.exists()
                && sidecar::read(&photo)?.is_some_and(|sidecar| sidecar.deleted_at.is_empty())
            {
                return Ok(Some(photo));
            }
        }
        Ok(None)
    }

    /// Undo a replacement that failed before the copy went. Edits are locked.
    fn put_back(&self, copy: &Path, anchor: &Path, sidecar: &Sidecar) -> Result<()> {
        if !sidecar::path_for(copy).exists() {
            self.move_photo(anchor, copy, Original::Here, None)?;
        }
        sidecar::write(copy, sidecar)?;
        self.reindex(copy)
    }
}

/// Only files whose EXIF could be read are remembered, which needs ImageIO.
#[cfg(all(test, target_os = "macos"))]
mod tests {
    use super::*;
    use crate::index::{Asset, SourceFile};
    use crate::library::test_support::*;
    use crate::library::{ImportOptions, NewReview};
    use crate::vault::edit::Edit;
    use crate::vault::history;

    struct Copied {
        tmp: tempfile::TempDir,
        library: Library,
        path: PathBuf,
        id: String,
    }

    impl Copied {
        /// A folder of 01.jpg to 03.jpg that was copied in, then linked.
        fn new() -> Copied {
            let (tmp, library) = new_library();
            let path = copy_fixture("scans", &tmp.path().join("Drive")).canonicalize().unwrap();
            library.import(&path, &ImportOptions::default(), |_, _| {}).unwrap();
            let source =
                Source { name: "Drive".into(), path: path.clone(), linked: true, ..Default::default() };
            let id = library.save_source(source).unwrap().source.id;
            Copied { tmp, library, path, id }
        }

        fn replace(&self) -> ReplaceReport {
            let report = self.library.replace_copies(&self.id, |_, _| {}).unwrap();
            assert_eq!(report.failed, Vec::<String>::new());
            report
        }

        fn waiting(&self) -> usize {
            self.library.copies(&self.id).unwrap().count
        }

        fn photo(&self, name: &str) -> Asset {
            let photos = self.library.assets().unwrap();
            photos.into_iter().find(|photo| photo.path.ends_with(name)).unwrap()
        }

        fn is_copy(&self, name: &str) -> bool {
            let photo = self.photo(name);
            photo.link.is_none() && self.library.vault.path.join(photo.path).exists()
        }

        fn edit(&self, name: &str, edit: Edit) {
            self.library.edit_assets(&[self.photo(name).id], &edit).unwrap();
        }
    }

    #[test]
    fn a_replaced_copy_is_the_same_photo_read_from_its_original() {
        let copied = Copied::new();
        let library = &copied.library;
        copied.edit("01.jpg", Edit::Rating(4));
        let before = copied.photo("01.jpg");
        library.start_review(NewReview { ids: vec![before.id], ..Default::default() }).unwrap();
        let bytes: u64 =
            (1..=3).map(|n| fs::metadata(copied.path.join(format!("0{n}.jpg"))).unwrap().len()).sum();
        assert_eq!(library.copies(&copied.id).unwrap(), Copies { count: 3, replaceable: 3, size: bytes });

        assert_eq!(copied.replace().replaced, 3);
        let after = copied.photo("01.jpg");
        assert_eq!((after.id, after.rating), (before.id, 4));
        assert_eq!(
            (&after.imported_at, &after.captured_at, after.width),
            (&before.imported_at, &before.captured_at, before.width)
        );
        assert_eq!(after.link.unwrap().original, Original::Here);
        assert_eq!(library.open_reviews().unwrap().len(), 1);
        let old = library.vault.path.join(&before.path);
        assert!(!old.exists() && !sidecar::path_for(&old).exists());
        assert!(copied.path.join("01.jpg").exists());
        assert!(library.preview(before.id).unwrap().exists());
        assert!(history::deleted_hashes(&library.vault.path).unwrap().is_empty());
        assert_eq!(copied.waiting(), 0);

        let report = library.sync_source(&copied.id, ImportOptions::default(), |_, _| {}).unwrap();
        assert_eq!((report.imported, report.duplicates, report.deleted), (0, 3, 0));
        assert_eq!(library.sync(|_, _| {}).unwrap().changed, 0);

        let Copied { tmp, library, .. } = copied;
        let library = reopen_without_index(&tmp, library);
        let photos = library.assets().unwrap();
        assert_eq!(photos.len(), 3);
        assert_eq!(photos.iter().filter(|photo| photo.rating == 4 && photo.link.is_some()).count(), 1);
    }

    #[test]
    fn only_copies_the_source_would_bring_in_are_replaced() {
        let copied = Copied::new();
        let library = &copied.library;
        for (name, time) in [
            ("01.jpg", "2019-05-04T09:00:00"),
            ("02.jpg", "2026-05-04T09:00:00"),
            ("03.jpg", "2026-05-05T09:00:00"),
        ] {
            let file = copied.path.join(name);
            let read = SourceFile {
                stamp: vault::stamp(&file),
                hash: Some(content_hash::of_file(&file).unwrap()),
                captured_at: Some(time.into()),
            };
            library.index.save_source_files(&[(file.to_string_lossy().into_owned(), read)]).unwrap();
        }
        let left_out = vec![LeftOut { path: "02.jpg".into(), taken_at: Some("2026-05-04T09:00:00".into()) }];
        let source = library.connected_source(&copied.id).unwrap();
        library.save_source(Source { from: "2026-01-01".into(), left_out, ..source }).unwrap();

        assert_eq!(copied.waiting(), 1);
        assert_eq!(copied.replace().replaced, 1);
        assert!(copied.is_copy("01.jpg") && copied.is_copy("02.jpg") && !copied.is_copy("03.jpg"));
    }

    #[test]
    fn suggestions_asked_for_before_a_copy_was_replaced_are_kept() {
        let copied = Copied::new();
        let id = copied.photo("01.jpg").id;
        copied.replace();
        copied.library.add_suggestions(id, vec![Default::default()]).unwrap();
        assert_eq!(copied.photo("01.jpg").suggestions.len(), 1);
    }

    #[test]
    fn a_copy_that_differs_from_its_original_is_kept() {
        let copied = Copied::new();
        // Same size and time, so only reading it shows the change.
        let file = copied.path.join("01.jpg");
        let modified = fs::metadata(&file).unwrap().modified().unwrap();
        let mut bytes = fs::read(&file).unwrap();
        *bytes.last_mut().unwrap() ^= 1;
        fs::write(&file, bytes).unwrap();
        fs::File::options().write(true).open(&file).unwrap().set_modified(modified).unwrap();
        let edited = copied.library.vault.path.join(copied.photo("02.jpg").path);
        fs::write(&edited, b"edited").unwrap();

        let report = copied.replace();
        assert_eq!((report.replaced, report.kept), (1, 2));
        assert!(copied.is_copy("01.jpg") && copied.is_copy("02.jpg") && !copied.is_copy("03.jpg"));
    }

    #[test]
    fn copies_without_an_original_to_read_or_already_deleted_are_left_alone() {
        let copied = Copied::new();
        fs::remove_file(copied.path.join("01.jpg")).unwrap();
        set_online_only(&copied.path.join("02.jpg"), true);
        copied.edit("03.jpg", Edit::Deleted(true));
        let copies = copied.library.copies(&copied.id).unwrap();
        assert_eq!(copies, Copies { count: 1, replaceable: 0, size: 0 });
        assert_eq!(copied.replace().replaced, 0);
        assert!(["01.jpg", "02.jpg", "03.jpg"].iter().all(|name| copied.is_copy(name)));
    }

    #[test]
    fn an_original_that_is_a_link_to_the_copy_is_not_replaced() {
        let copied = Copied::new();
        let copy = copied.library.vault.path.join(copied.photo("01.jpg").path);
        let hash = content_hash::of_file(&copy).unwrap();
        let file = copied.path.join("01.jpg");
        fs::remove_file(&file).unwrap();
        std::os::unix::fs::symlink(&copy, &file).unwrap();
        let source = copied.library.connected_source(&copied.id).unwrap();
        assert!(copied.library.replace_copy(&Waiting { file, hash }, &source).is_err());
        assert!(copied.is_copy("01.jpg"));
    }

    #[test]
    fn stopping_leaves_the_rest_to_be_continued() {
        let copied = Copied::new();
        let stop = |_, _| copied.library.locks.stop_import.request();
        let report = copied.library.replace_copies(&copied.id, stop).unwrap();
        assert_eq!((report.replaced, report.stopped), (1, true));
        assert_eq!(copied.waiting(), 2);
        assert_eq!(copied.replace().replaced, 2);
    }

    #[test]
    fn a_copy_that_cannot_be_replaced_stays_as_it_was() {
        let copied = Copied::new();
        let taken = linked::dir(&copied.library.vault.path, &copied.id).join("01.jpg");
        fs::create_dir_all(taken.parent().unwrap()).unwrap();
        fs::write(sidecar::path_for(&taken), b"from another Mac").unwrap();
        // A locked file can't be moved to the Trash.
        let locked = copied.library.vault.path.join(copied.photo("02.jpg").path);
        let lock = |flag| std::process::Command::new("chflags").arg(flag).arg(&locked).status().unwrap();
        for name in ["01.jpg", "02.jpg"] {
            copied.edit(name, Edit::Rating(5));
        }

        assert!(lock("uchg").success());
        let report = copied.library.replace_copies(&copied.id, |_, _| {}).unwrap();
        assert!(lock("nouchg").success());
        assert_eq!((report.replaced, report.failed.len()), (1, 2));
        for name in ["01.jpg", "02.jpg"] {
            assert!(copied.is_copy(name));
            let photo = copied.library.vault.path.join(copied.photo(name).path);
            let sidecar = sidecar::read(&photo).unwrap().unwrap();
            assert_eq!((sidecar.rating, sidecar.linked_file), (5, None));
        }
        assert_eq!(copied.waiting(), 2);
    }
}
