//! Keeping the index in step with a vault that Finder, iCloud Drive and other Macs
//! change too. Rows are updated in place, so a photo keeps its id.

use super::Library;
use crate::error::Result;
use crate::media::{self, Kind};
use crate::vault::sidecar;
use crate::vault::{conflict, modified, relative_path, walk};
use serde::Serialize;
use std::path::{Path, PathBuf};

#[derive(Serialize, Clone, Debug, Default, PartialEq)]
pub struct SyncReport {
    /// Photos read again or dropped, and roll or collection copies settled.
    pub changed: usize,
    /// Photos whose sidecar had a conflict copy merged in.
    pub merged: usize,
}

impl Library {
    /// Merge conflict copies, read again each photo whose file or sidecar changed since it
    /// was indexed, and drop rows whose photo is gone. `progress(done, total)` counts the
    /// photos read, from 0: the first can take a while when iCloud has to download it.
    pub fn sync(&self, progress: impl Fn(usize, usize)) -> Result<SyncReport> {
        let _busy = self.lock();
        let root = &self.vault.path;
        let files = walk(root)?;
        let settled = conflict::settle_records(root)?;

        let mut gone = self.index.stamps()?;
        let mut stale = Vec::new();
        for photo in files.iter().filter(|file| media::kind(file) == Kind::Photo) {
            let indexed = gone.remove(&relative_path(root, photo));
            if indexed.is_none_or(|(stamp, roll_id)| stamp != self.stamp(photo, &roll_id)) {
                stale.push(photo);
            }
        }
        let gone: Vec<String> = gone.into_keys().collect();
        self.index.remove(&gone)?;
        if !stale.is_empty() {
            progress(0, stale.len());
        }
        for (done, photo) in stale.iter().enumerate() {
            // A sidecar caught halfway through syncing fails to read; the next sync retries it.
            if let Err(e) = self.reindex(photo) {
                eprintln!("{}: {e}", photo.display());
            }
            progress(done + 1, stale.len());
        }
        let merged = self.merge_sidecar_copies(&files)?;
        Ok(SyncReport { changed: stale.len() + gone.len() + settled, merged })
    }

    /// Read every photo again. Returns how many there are.
    pub fn rebuild(&self) -> Result<usize> {
        self.index.forget_stamps()?;
        self.sync(|_, _| {})?;
        Ok(self.index.stamps()?.len())
    }

    /// A sidecar whose photo isn't there is a conflict copy if a photo in its folder has the
    /// same content hash. Merge it into that photo's sidecar and set it aside.
    fn merge_sidecar_copies(&self, files: &[PathBuf]) -> Result<usize> {
        let mut merged = 0;
        for copy in files.iter().filter(|file| file.extension().is_some_and(|ext| ext == "xmp")) {
            // `sidecar::read` takes the photo a sidecar is named for, here one that's missing.
            let named = copy.with_extension("");
            if named.exists() {
                continue;
            }
            let Some(theirs) = sidecar::read(&named).ok().flatten().filter(|s| !s.hash.is_empty()) else {
                continue;
            };
            let Some(photo) = self
                .index
                .paths_with_hash(&theirs.hash)?
                .into_iter()
                .map(|path| self.vault.path.join(path))
                .find(|photo| photo.parent() == copy.parent())
            else {
                continue;
            };
            let theirs_newer = modified(copy) > modified(&sidecar::path_for(&photo));
            self.update_sidecar(&photo, |ours| ours.merge(theirs, theirs_newer))?;
            conflict::set_aside(&self.vault.path, copy)?;
            merged += 1;
        }
        Ok(merged)
    }

    /// Whether the index already has every change in `paths`, as it does after Fixer's own
    /// edits, so a sync would find nothing.
    pub fn in_step<'a>(&self, paths: impl IntoIterator<Item = &'a Path>) -> bool {
        paths.into_iter().all(|path| {
            let Ok(relative) = path.strip_prefix(&self.vault.path) else { return true };
            // Hidden files (temp files, .DS_Store, `.fixer/`) are never photos or sidecars.
            if relative.components().any(|c| c.as_os_str().to_string_lossy().starts_with('.')) {
                return true;
            }
            let photo = if path.extension().is_some_and(|ext| ext == "xmp") {
                path.with_extension("")
            } else {
                path.to_path_buf()
            };
            media::kind(&photo) == Kind::Photo
                && self
                    .index
                    .indexed(&relative_path(&self.vault.path, &photo))
                    .ok()
                    .flatten()
                    .is_some_and(|(stamp, _)| stamp.starts_with(&format!("{} ", self.files_stamp(&photo))))
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::test_support::{copy_fixture, new_library};
    use crate::vault::edit::Edit;
    use std::cell::RefCell;
    use std::fs;
    use std::time::Duration;

    /// Two Macs: one vault folder, an index each.
    fn two_macs() -> (tempfile::TempDir, Library, Library) {
        let (tmp, mac_a) = new_library();
        mac_a.import(&copy_fixture("scans", &tmp.path().join("scans")), |_, _| {}).unwrap();
        let mac_b = Library::open(mac_a.vault().clone(), &tmp.path().join("index-b")).unwrap();
        let seen = RefCell::new(Vec::new());
        assert_eq!(mac_b.sync(|done, total| seen.borrow_mut().push((done, total))).unwrap().changed, 3);
        assert_eq!(seen.into_inner(), [(0, 3), (1, 3), (2, 3), (3, 3)]);
        (tmp, mac_a, mac_b)
    }

    #[test]
    fn changes_on_one_mac_reach_the_other() {
        let (_tmp, mac_a, mac_b) = two_macs();
        assert_eq!(mac_a.sync(|_, _| {}).unwrap(), SyncReport::default(), "its own writes are known");

        let a = &mac_a.assets().unwrap()[0];
        let ids: Vec<_> = mac_b.assets().unwrap().iter().map(|asset| asset.id).collect();
        mac_a.edit_assets(&[a.id], &Edit::Rating(5)).unwrap();
        let xmp = sidecar::path_for(&mac_a.vault().path.join(&a.path));
        assert!(mac_a.in_step([xmp.as_path()]), "its own edit");
        assert!(!mac_b.in_step([xmp.as_path()]));
        assert_eq!(mac_b.sync(|_, _| {}).unwrap().changed, 1);
        let assets = mac_b.assets().unwrap();
        assert_eq!(assets.iter().find(|b| b.path == a.path).unwrap().rating, 5);
        assert_eq!(assets.iter().map(|asset| asset.id).collect::<Vec<_>>(), ids, "ids are kept");

        fs::remove_file(mac_a.vault().path.join(&a.path)).unwrap();
        assert_eq!(mac_b.sync(|_, _| {}).unwrap().changed, 1);
        assert_eq!(mac_b.assets().unwrap().len(), 2);
    }

    #[test]
    fn a_conflict_copy_of_a_sidecar_is_merged_and_kept() {
        let (_tmp, mac_a, mac_b) = two_macs();
        let a = &mac_a.assets().unwrap()[0];
        mac_a.edit_assets(&[a.id], &Edit::AddTags(vec!["Night".into()])).unwrap();
        let photo = mac_a.vault().path.join(&a.path);
        let mut theirs = sidecar::read(&photo).unwrap().unwrap();
        theirs.tags = vec!["Crowd".into()];
        theirs.favorite = true;
        std::thread::sleep(Duration::from_millis(20));
        let copy = photo.with_file_name("copy 2.jpg");
        sidecar::write(&copy, &theirs).unwrap();

        assert_eq!(mac_b.sync(|_, _| {}).unwrap().merged, 1);
        let merged = sidecar::read(&photo).unwrap().unwrap();
        assert_eq!(merged.tags, ["Night", "Crowd"]);
        assert!(merged.favorite);
        assert!(!sidecar::path_for(&copy).exists());
        let kept = mac_a.vault().path.join(".fixer/conflicts").join(&a.path).with_file_name("copy 2.jpg.xmp");
        assert!(kept.exists());
        assert!(mac_b.assets().unwrap().iter().find(|b| b.path == a.path).unwrap().favorite);
        assert_eq!(mac_a.sync(|_, _| {}).unwrap(), SyncReport { changed: 1, merged: 0 });
    }
}
