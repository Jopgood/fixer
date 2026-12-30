//! Keeping the index in step with a vault that Finder, iCloud Drive and other Macs
//! change too. Rows are updated in place, so a photo keeps its id.

use super::Library;
use crate::error::Result;
use crate::media::{self, Kind};
use crate::vault::sidecar::{self, Sidecar};
use crate::vault::versions::{self, Version};
use crate::vault::{FIXER_DIR, conflict, linked, modified, relative_path, source, walk};
use serde::Serialize;
use std::collections::HashSet;
use std::path::{Path, PathBuf};

#[derive(Serialize, Clone, Debug, Default, PartialEq)]
pub struct SyncReport {
    /// Photos read again or dropped, taken off a roll or cleared out, and collection copies settled.
    pub changed: usize,
    /// Photos whose sidecar had a conflict copy merged in.
    pub merged: usize,
}

impl Library {
    /// Merge conflict copies, read again each photo whose file or sidecar changed since it
    /// was indexed, drop rows whose photo is gone, convert the rolls of an older vault, and
    /// clear out Recently Deleted if that's turned on.
    /// `progress(done, total)` counts the photos read, from 0: the first can take a while
    /// when iCloud has to download it.
    pub fn sync(&self, progress: impl Fn(usize, usize)) -> Result<SyncReport> {
        let _busy = self.lock();
        let root = &self.vault.path;
        let mut files = walk(root)?;
        let settled = {
            let _editing = self.lock_edits();
            conflict::settle_records(root)?
        };

        let mut photos: Vec<_> =
            files.iter().filter(|file| media::kind(file) == Kind::Photo).cloned().collect();
        let sources = source::load_all(root)?;
        for source in sources.iter().filter(|source| source.linked) {
            let sidecars = linked::sidecars(root, &source.id)?;
            let named = sidecars.iter().map(|xmp| xmp.with_extension(""));
            photos.extend(named.filter(|photo| media::kind(photo) == Kind::Photo));
            files.extend(sidecars);
        }

        let mut gone = self.index.stamps()?;
        let mut stale = Vec::new();
        let mut newly_linked = HashSet::new();
        for photo in &photos {
            let indexed = gone.remove(&relative_path(root, photo));
            if indexed.is_none() {
                newly_linked.extend(self.link(photo).map(|(source, _)| source));
            }
            if indexed.is_none_or(|stamp| stamp != self.stamp(photo)) {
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
        for source in sources.iter().filter(|source| newly_linked.contains(&source.id)) {
            self.check_originals(source)?;
        }
        let merged = self.merge_sidecar_copies(&files)?;
        let converted = self.convert_rolls()?;
        // Last, so a photo restored on another Mac has been read as restored.
        let cleared = self.clear_recently_deleted()?;
        Ok(SyncReport { changed: stale.len() + gone.len() + settled + converted + cleared, merged })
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
            // A linked photo is never there. A copy of its sidecar has a name like `a.jpg 2.xmp`.
            let has_photo = match self.link(&named) {
                Some(_) => media::kind(&named) == Kind::Photo,
                None => named.exists(),
            };
            if has_photo {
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
            let copied = modified(copy);
            self.update_sidecar_as_of(&photo, |ours| {
                let changed = modified(&sidecar::path_for(&photo));
                ours.merge(theirs, copied > changed);
                changed.max(copied)
            })?;
            conflict::set_aside(&self.vault.path, copy)?;
            merged += 1;
        }
        Ok(merged)
    }

    /// Every sidecar and record in the vault.
    pub fn versioned_files(&self) -> Result<Vec<PathBuf>> {
        let root = &self.vault.path;
        let mut files = walk(root)?;
        let fixer = root.join(FIXER_DIR);
        let kinds = ["rolls", "collections", "sources", "reviews"].map(|kind| fixer.join(kind));
        for dir in std::iter::once(fixer).chain(kinds) {
            // A vault without any of a kind has no folder for it.
            files.extend(std::fs::read_dir(dir).into_iter().flatten().flatten().map(|entry| entry.path()));
        }
        for source in source::load_all(root)?.iter().filter(|source| source.linked) {
            files.extend(linked::sidecars(root, &source.id)?);
        }
        files.retain(|file| self.can_have_versions(file));
        Ok(files)
    }

    /// Whether `file` is a sidecar or a record, the files `settle_versions` can settle.
    pub fn can_have_versions(&self, file: &Path) -> bool {
        self.versioned_photo(file).is_some() || conflict::is_editable_record(&self.vault.path, file)
    }

    /// Settle the versions iCloud Drive kept of `file`, if it's a sidecar or a record.
    /// Returns whether the file changed. Asking takes about a millisecond a file, so check
    /// the ones that changed, not the whole vault each time.
    pub fn settle_versions(&self, file: &Path) -> Result<bool> {
        if !self.can_have_versions(file) || versions::unresolved(file).is_empty() {
            return Ok(false);
        }
        let _busy = self.lock();
        let versions = versions::unresolved(file);
        let before = std::fs::read(file)?;
        let settled = match self.versioned_photo(file) {
            Some(photo) => self.merge_sidecar_versions(&photo, &versions)?,
            None => {
                let _editing = self.lock_edits();
                conflict::settle_record_versions(&self.vault.path, file, &versions)?
            }
        };
        for version in settled {
            version.resolve();
        }
        Ok(std::fs::read(file)? != before)
    }

    /// The photo `file` is the sidecar of.
    fn versioned_photo(&self, file: &Path) -> Option<PathBuf> {
        let relative = file.strip_prefix(&self.vault.path).ok()?;
        let photo = file.with_extension("");
        if self.link(&photo).is_some() {
            // Only photos of a source that's in Fixer are in the index.
            let is_sidecar = file.extension()? == "xmp" && file.exists();
            let indexed =
                is_sidecar && self.index.indexed(&relative_path(&self.vault.path, &photo)).ok()?.is_some();
            return indexed.then_some(photo);
        }
        let hidden = relative.components().any(|c| c.as_os_str().to_string_lossy().starts_with('.'));
        (!hidden && file.extension()? == "xmp" && media::kind(&photo) == Kind::Photo && photo.exists())
            .then_some(photo)
    }

    /// Merge versions of a photo's sidecar into it and keep a copy of each. Returns the ones
    /// dealt with: one that can't be read, or describes another photo, is left alone.
    fn merge_sidecar_versions<'a>(&self, photo: &Path, versions: &'a [Version]) -> Result<Vec<&'a Version>> {
        let Some(ours) = sidecar::read(photo)? else { return Ok(Vec::new()) };
        let mut theirs: Vec<_> = versions
            .iter()
            .filter_map(|version| Some((version, sidecar::read_file(&version.path).ok()??)))
            // Any version of a linked photo's sidecar is about the file at that path.
            .filter(|(_, sidecar)| sidecar.hash == ours.hash || self.link(photo).is_some())
            .collect();
        theirs.sort_by_key(|(version, _)| version.modified);

        let xmp = sidecar::path_for(photo);
        for (version, _) in &theirs {
            conflict::keep_version(&self.vault.path, &xmp, &version.path, version.modified)?;
        }
        let merge = |ours: &mut Sidecar| {
            let mut newest = modified(&xmp);
            for (version, sidecar) in &theirs {
                let newer = Some(version.modified) > newest;
                ours.merge(sidecar.clone(), newer);
                newest = newest.max(Some(version.modified));
            }
            newest
        };
        // When both Macs merge the same versions, writing equal files again would only make
        // iCloud see another conflict.
        let mut merged = ours.clone();
        merge(&mut merged);
        if merged != ours {
            self.update_sidecar_as_of(photo, merge)?;
        }
        Ok(theirs.into_iter().map(|(version, _)| version).collect())
    }

    /// Whether the index already has every change in `paths`, as it does after Fixer's own
    /// edits, so a sync would find nothing.
    pub fn in_step<'a>(&self, paths: impl IntoIterator<Item = &'a Path>) -> bool {
        paths.into_iter().all(|path| {
            let Ok(relative) = path.strip_prefix(&self.vault.path) else { return true };
            // Hidden files (temp files, .DS_Store, `.fixer/`) are never photos, and only linked
            // photos have a sidecar among them.
            let is_sidecar = path.extension().is_some_and(|ext| ext == "xmp");
            let hidden_name = path.file_name().is_some_and(|name| name.to_string_lossy().starts_with('.'));
            let linked = is_sidecar && !hidden_name && linked::split(relative).is_some();
            if !linked && relative.components().any(|c| c.as_os_str().to_string_lossy().starts_with('.')) {
                return true;
            }
            let photo = if is_sidecar { path.with_extension("") } else { path.to_path_buf() };
            media::kind(&photo) == Kind::Photo
                && self
                    .index
                    .indexed(&relative_path(&self.vault.path, &photo))
                    .ok()
                    .flatten()
                    .is_some_and(|(stamp, _)| stamp == self.stamp(&photo))
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::ImportOptions;
    use crate::library::test_support::{copy_fixture, new_library};
    use crate::vault::edit::Edit;
    use std::cell::RefCell;
    use std::fs;
    use std::os::unix::fs::MetadataExt;
    use std::time::Duration;

    /// Two Macs: one vault folder, an index each.
    fn two_macs() -> (tempfile::TempDir, Library, Library) {
        let (tmp, mac_a) = new_library();
        mac_a
            .import(&copy_fixture("scans", &tmp.path().join("scans")), &ImportOptions::default(), |_, _| {})
            .unwrap();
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

    #[test]
    fn versions_of_a_sidecar_are_merged_and_kept() {
        let (tmp, mac_a, _) = two_macs();
        let a = &mac_a.assets().unwrap()[0];
        let photo = mac_a.vault().path.join(&a.path);
        let xmp = sidecar::path_for(&photo);
        mac_a.edit_assets(&[a.id], &Edit::AddTags(vec!["Night".into()])).unwrap();
        mac_a.edit_assets(&[a.id], &Edit::Rating(3)).unwrap();
        let ours = sidecar::read(&photo).unwrap().unwrap();
        let hour = Duration::from_secs(3600);
        let ours_at = modified(&xmp).unwrap() - hour * 5;
        fs::File::open(&xmp).unwrap().set_modified(ours_at).unwrap();
        let version = |name: &str, modified, change: &dyn Fn(&mut Sidecar)| {
            let mut theirs = Sidecar { tags: vec![name.into()], ..ours.clone() };
            change(&mut theirs);
            let named = tmp.path().join(name);
            sidecar::write(&named, &theirs).unwrap();
            Version::new(sidecar::path_for(&named), modified)
        };
        let versions = [
            version("Newest", ours_at + hour * 2, &|s| s.rating = 5),
            version("Newer", ours_at + hour, &|s| s.rating = 4),
            version("Older", ours_at - hour, &|s| s.rating = 1),
            version("Another photo", ours_at + hour * 3, &|s| s.hash = "blake3:other".into()),
        ];

        assert_eq!(mac_a.merge_sidecar_versions(&photo, &versions).unwrap().len(), 3);
        let merged = sidecar::read(&photo).unwrap().unwrap();
        assert_eq!(merged.tags, ["Night", "Older", "Newer", "Newest"]);
        assert_eq!(merged.rating, 5);
        assert_eq!(mac_a.assets().unwrap().iter().find(|b| b.path == a.path).unwrap().rating, 5);
        let kept = mac_a.vault().path.join(".fixer/conflicts").join(&a.path);
        assert_eq!(fs::read_dir(kept.parent().unwrap()).unwrap().count(), 3);

        assert_eq!(modified(&xmp), Some(ours_at + hour * 2), "as old as the newest edit in it");

        // Every write swaps in a new file.
        let written = fs::metadata(&xmp).unwrap().ino();
        mac_a.merge_sidecar_versions(&photo, &versions).unwrap();
        assert_eq!(fs::metadata(&xmp).unwrap().ino(), written, "nothing new, so nothing written");
        assert_eq!(fs::read_dir(kept.parent().unwrap()).unwrap().count(), 3);

        let late = [version("Late", ours_at + hour * 3, &|s| s.rating = 2)];
        mac_a.merge_sidecar_versions(&photo, &late).unwrap();
        assert_eq!(sidecar::read(&photo).unwrap().unwrap().rating, 2, "an edit made before the merge");
    }

    #[test]
    fn sidecars_and_records_can_have_versions() {
        let (_tmp, mac_a, _) = two_macs();
        crate::vault::sidebar::save(&mac_a.vault().path, &Default::default()).unwrap();
        let files = mac_a.versioned_files().unwrap();
        assert_eq!(files.len(), 4, "three sidecars and the sidebar order: {files:?}");
        assert!(!mac_a.settle_versions(&files[0]).unwrap());
    }
}
