//! Recently Deleted. Removing a photo only marks its sidecar, an edit like any other
//! (`Edit::Deleted`); this is what happens after that. A photo leaves the vault only from
//! here, for the Mac's Trash.

use super::Library;
use crate::dates;
use crate::error::{Error, Result};
use crate::trash;
use crate::vault::history::{self, DeletedPhoto, Deletion};
use crate::vault::recently_deleted::{self, RecentlyDeleted};
use crate::vault::sidecar;
use crate::vault::{linked, relative_path, versions};
use serde::Serialize;
use std::path::Path;

/// Photos trashed between writing records, so that quitting part-way leaves few without one.
const RECORD_EVERY: usize = 20;

#[derive(Serialize, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct DeleteReport {
    pub deleted: usize,
    /// `<file>: <reason>` for each photo that's still in Recently Deleted.
    pub failed: Vec<String>,
}

impl Library {
    pub fn recently_deleted(&self) -> RecentlyDeleted {
        recently_deleted::load(&self.vault.path)
    }

    pub fn save_recently_deleted(&self, settings: &RecentlyDeleted) -> Result<()> {
        let _editing = self.lock_edits();
        recently_deleted::save(&self.vault.path, settings)
    }

    /// Move photos and their sidecars to the Mac's Trash. Only ones in Recently Deleted go:
    /// one restored in the meantime, here or on another Mac, stays. Linked ones stay too, since
    /// Fixer has no copy: `delete_original` takes one at a time.
    pub fn delete_for_good(&self, ids: &[i64]) -> Result<DeleteReport> {
        let _busy = self.lock();
        let is_linked = |id: &i64| self.photo(*id).is_ok_and(|photo| self.link(&photo).is_some());
        self.trash(&ids.iter().copied().filter(|id| !is_linked(id)).collect::<Vec<_>>())
    }

    /// Move a linked photo's original and its sidecar to the Mac's Trash, if it's in Recently
    /// Deleted.
    pub fn delete_original(&self, id: i64) -> Result<DeleteReport> {
        let _busy = self.lock();
        self.trash(&[id])
    }

    /// Trash what has been in Recently Deleted longer than the setting allows. `busy` is held.
    pub(super) fn clear_recently_deleted(&self) -> Result<usize> {
        let Some(days) = self.recently_deleted().clear_after_days else { return Ok(0) };
        let Some(cutoff) = dates::days_ago(days.get()) else { return Ok(0) };
        let mut old = Vec::new();
        for photo in self.index.deleted()? {
            let file = self.vault.path.join(&photo.path);
            // A version iCloud kept may say it was restored.
            if photo.deleted_at < cutoff
                && self.link(&file).is_none()
                && versions::unresolved(&sidecar::path_for(&file)).is_empty()
            {
                old.push(photo.id);
            }
        }
        let report = self.trash(&old)?;
        for failed in &report.failed {
            eprintln!("clearing Recently Deleted: {failed}");
        }
        Ok(report.deleted)
    }

    fn trash(&self, ids: &[i64]) -> Result<DeleteReport> {
        let mut report = DeleteReport::default();
        let deleted_at = dates::timestamp();
        for batch in ids.chunks(RECORD_EVERY) {
            self.trash_batch(batch, &deleted_at, &mut report)?;
        }
        Ok(report)
    }

    fn trash_file(&self, photo: &Path) -> Result<()> {
        match self.link(photo) {
            None => trash::put(photo),
            Some((source, path)) => {
                let source = self.connected_source(&source)?;
                let original = source.path.join(path);
                if !original.exists() {
                    return Ok(());
                }
                let last_read = sidecar::read_or_new(photo)?.linked_file;
                if last_read.is_some_and(|file| file.stamp != linked::file_stamp(&original)) {
                    return Err(Error::invalid(format!(
                        "The file has changed since the last sync. Sync {}, then check the photo before deleting it.",
                        source.name
                    )));
                }
                trash::put(&original)
            }
        }
    }

    fn trash_batch(&self, ids: &[i64], deleted_at: &str, report: &mut DeleteReport) -> Result<()> {
        let mut photos = Vec::new();
        let mut gone = Vec::new();
        for &id in ids {
            let Ok(photo) = self.photo(id) else { continue };
            // Held for the whole photo, so an edit can't write a sidecar for one that has gone.
            let _editing = self.lock_edits();
            let trashed = sidecar::read(&photo).and_then(|found| match found {
                Some(found) if !found.deleted_at.is_empty() => self.trash_file(&photo).map(|()| Some(found)),
                _ => self.reindex(&photo).map(|()| None),
            });
            match trashed {
                Ok(Some(found)) => {
                    let xmp = sidecar::path_for(&photo);
                    if let Err(e) = trash::put(&xmp) {
                        eprintln!("{}: {e}", xmp.display());
                    }
                    gone.push(relative_path(&self.vault.path, &photo));
                    photos.push(DeletedPhoto {
                        hash: found.hash,
                        original_filename: found.original_filename,
                        removed_at: found.deleted_at,
                    });
                }
                Ok(None) => {}
                Err(e) => report.failed.push(format!("{}: {e}", photo.display())),
            }
        }
        report.deleted += photos.len();
        if !photos.is_empty() {
            let hashes: Vec<_> = photos.iter().map(|photo| photo.hash.clone()).collect();
            // The photos have gone whether or not this can be written.
            let deletion = Deletion { deleted_at: deleted_at.to_string(), photos };
            if let Err(e) = history::add_deletion(&self.vault.path, &deletion) {
                eprintln!("recording a deletion: {e}");
            }
            self.index.remove(&gone)?;
            for hash in hashes {
                if self.index.paths_with_hash(&hash)?.is_empty() {
                    self.cache.remove(&hash);
                }
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::ImportOptions;
    use crate::library::test_support::*;
    use crate::vault::edit::Edit;
    use std::fs;
    use std::num::NonZeroU32;

    fn with_photos() -> (tempfile::TempDir, Library, Vec<i64>) {
        let (tmp, library) = new_library();
        library
            .import(&copy_fixture("scans", &tmp.path().join("scans")), &ImportOptions::default(), |_, _| {})
            .unwrap();
        let ids = library.assets().unwrap().iter().map(|a| a.id).collect();
        (tmp, library, ids)
    }

    #[test]
    fn a_removed_photo_keeps_its_file_and_comes_back_as_it_was() {
        let (tmp, library, ids) = with_photos();
        library.edit_assets(&ids[..1], &Edit::Rating(4)).unwrap();
        let removed = library.edit_assets(&ids[..1], &Edit::Deleted(true)).unwrap().remove(0);
        assert!(removed.deleted_at.is_some());
        assert!(library.vault().path.join(&removed.path).exists());
        assert_eq!(library.index.unembedded().unwrap().len(), ids.len() - 1);

        let library = reopen_without_index(&tmp, library);
        let found = library.assets().unwrap().into_iter().find(|a| a.path == removed.path).unwrap();
        assert_eq!(found.deleted_at, removed.deleted_at);
        let restored = library.edit_assets(&[found.id], &Edit::Deleted(false)).unwrap().remove(0);
        assert_eq!((restored.deleted_at, restored.rating), (None, 4));
    }

    #[test]
    fn only_photos_in_recently_deleted_are_trashed() {
        let (_tmp, library, ids) = with_photos();
        let assets = library.edit_assets(&ids[..2], &Edit::Deleted(true)).unwrap();
        let files: Vec<_> = assets.iter().map(|a| library.vault().path.join(&a.path)).collect();
        // Another Mac restored the second, and this index hasn't heard.
        let restored =
            sidecar::Sidecar { deleted_at: String::new(), ..sidecar::read(&files[1]).unwrap().unwrap() };
        sidecar::write(&files[1], &restored).unwrap();

        let report = library.delete_for_good(&ids).unwrap();
        assert_eq!((report.deleted, report.failed.len()), (1, 0));
        assert!(!files[0].exists() && !sidecar::path_for(&files[0]).exists());
        assert!(files[1].exists());
        let left = library.assets().unwrap();
        assert_eq!(left.len(), ids.len() - 1);
        assert!(left.iter().all(|a| a.deleted_at.is_none()));
        assert_eq!(history::deleted_hashes(&library.vault().path).unwrap().len(), 1);
    }

    #[cfg(unix)]
    #[test]
    fn a_photo_that_cannot_be_trashed_stays() {
        use std::os::unix::fs::PermissionsExt;

        let (_tmp, library, ids) = with_photos();
        let asset = library.edit_assets(&ids[..1], &Edit::Deleted(true)).unwrap().remove(0);
        let photo = library.vault().path.join(&asset.path);
        let mode =
            |mode| fs::set_permissions(photo.parent().unwrap(), fs::Permissions::from_mode(mode)).unwrap();
        mode(0o555);
        let report = library.delete_for_good(&ids[..1]).unwrap();
        mode(0o755);
        assert_eq!((report.deleted, report.failed.len()), (0, 1));
        assert!(library.assets().unwrap().iter().any(|a| a.id == ids[0] && a.deleted_at.is_some()));
        assert!(history::deleted_hashes(&library.vault().path).unwrap().is_empty());
    }

    #[test]
    fn a_long_deletion_is_recorded_as_it_goes() {
        let (tmp, library) = new_library();
        let source = tmp.path().join("many");
        fs::create_dir(&source).unwrap();
        for i in 0..=RECORD_EVERY {
            fs::write(source.join(format!("{i}.jpg")), format!("photo {i}")).unwrap();
        }
        library.import(&source, &ImportOptions::default(), |_, _| {}).unwrap();
        let ids: Vec<i64> = library.assets().unwrap().iter().map(|a| a.id).collect();
        library.edit_assets(&ids, &Edit::Deleted(true)).unwrap();

        assert_eq!(library.delete_for_good(&ids).unwrap().deleted, RECORD_EVERY + 1);
        let vault = &library.vault().path;
        assert_eq!(fs::read_dir(vault.join(".fixer/deleted")).unwrap().count(), 2);
        assert_eq!(history::deleted_hashes(vault).unwrap().len(), RECORD_EVERY + 1);
        assert!(library.assets().unwrap().is_empty());
    }

    #[test]
    fn clears_only_what_is_older_than_the_setting() {
        let (_tmp, library, ids) = with_photos();
        let assets = library.edit_assets(&ids[..2], &Edit::Deleted(true)).unwrap();
        let old = library.vault().path.join(&assets[0].path);
        library.update_sidecar(&old, |s| s.deleted_at = dates::days_ago(31).unwrap()).unwrap();

        library.sync(|_, _| {}).unwrap();
        assert!(old.exists(), "off until someone turns it on");
        for (days, left) in [(u32::MAX, ids.len()), (90, ids.len()), (30, ids.len() - 1)] {
            library
                .save_recently_deleted(&RecentlyDeleted { clear_after_days: NonZeroU32::new(days) })
                .unwrap();
            let changed = library.sync(|_, _| {}).unwrap().changed;
            assert_eq!((library.assets().unwrap().len(), changed), (left, ids.len() - left));
        }
        assert!(!old.exists());
    }
}
