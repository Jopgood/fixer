//! Import a folder: copy its photos into the vault under `YYYY/YYYY-MM-DD <folder name>/`,
//! keeping original names and subfolders, each copy verified by its hash. A photo
//! already in the vault is never imported twice, and the source is never changed.

use super::Library;
use crate::content_hash;
use crate::dates;
use crate::error::{Error, Result};
use crate::index::IndexRow;
use crate::media::{self, Info, Kind};
use crate::vault::edit::Edit;
use crate::vault::history;
use crate::vault::sidecar::{self, Sidecar};
use crate::vault::{relative_path, walk};
use serde::Serialize;
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Serialize, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct ImportReport {
    pub imported: usize,
    pub duplicates: usize,
    /// Skipped: removed from the vault before, whether or not they're still in Recently Deleted.
    pub deleted: usize,
    /// Taken back out of Recently Deleted instead of copied again.
    pub restored: usize,
    /// Skipped: Fixer doesn't catalogue video yet.
    pub videos: usize,
    pub other: usize,
    /// `<file>: <reason>` for each photo that couldn't be copied.
    pub failed: Vec<String>,
}

struct NewPhoto {
    source: PathBuf,
    hash: String,
    info: Info,
}

impl Library {
    /// Import `source`. `bring_back` includes photos deleted before, which are otherwise
    /// skipped. `progress(done, total)` counts each photo twice: hashed, then copied.
    pub fn import(
        &self,
        source: &Path,
        bring_back: bool,
        progress: impl Fn(usize, usize),
    ) -> Result<ImportReport> {
        let _busy = self.lock();
        let vault = self.vault.path.canonicalize()?;
        let source = source.canonicalize()?;
        if source.starts_with(&vault) || vault.starts_with(&source) {
            return Err(Error::invalid("Pick a folder outside the vault."));
        }

        let mut report = ImportReport::default();
        let mut photos = Vec::new();
        for file in walk(&source)? {
            match media::kind(&file) {
                Kind::Photo => photos.push(file),
                Kind::Video => report.videos += 1,
                Kind::Other => report.other += 1,
            }
        }
        let total = photos.len() * 2;
        let new = self.find_new(photos, bring_back, &mut report, |done| progress(done, total))?;
        let imported_at = dates::timestamp();
        if new.is_empty() {
            progress(total, total);
            return Ok(self.record_import(imported_at, source, None, report));
        }

        let dir = new_folder(&vault, &source, &new);
        let already = total - new.len();
        for (i, photo) in new.into_iter().enumerate() {
            progress(already + i + 1, total);
            let label = photo.source.display().to_string();
            match self.copy_in(photo, &source, &dir, &vault, &imported_at) {
                Ok(()) => report.imported += 1,
                Err(e) => report.failed.push(format!("{label}: {e}")),
            }
        }
        let folder = relative_path(&vault, &dir);
        Ok(self.record_import(imported_at, source, Some(folder), report))
    }

    /// The photos are in whether or not this can be written, so failing is only logged.
    fn record_import(
        &self,
        imported_at: String,
        source: PathBuf,
        folder: Option<String>,
        report: ImportReport,
    ) -> ImportReport {
        let import = history::Import { imported_at, source, folder, report };
        if let Err(e) = history::add_import(&self.vault.path, &import) {
            eprintln!("recording an import: {e}");
        }
        import.report
    }

    /// Hash every photo and keep those not already in the vault or earlier in this batch.
    fn find_new(
        &self,
        photos: Vec<PathBuf>,
        bring_back: bool,
        report: &mut ImportReport,
        progress: impl Fn(usize),
    ) -> Result<Vec<NewPhoto>> {
        let deleted_for_good = history::deleted_hashes(&self.vault.path)?;
        let mut seen = HashSet::new();
        let mut new = Vec::new();
        for (i, file) in photos.into_iter().enumerate() {
            progress(i + 1);
            let hash = match content_hash::of_file(&file) {
                Ok(hash) => hash,
                Err(e) => {
                    report.failed.push(format!("{}: {e}", file.display()));
                    continue;
                }
            };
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
            let info = media::read(&file).unwrap_or_default();
            new.push(NewPhoto { source: file, hash, info });
        }
        Ok(new)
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
            .source
            .strip_prefix(source)
            .map_err(|_| Error::invalid("Not in the folder being imported."))?;
        let dest = dir.join(relative);
        copy_verified(&photo.source, &dest, &photo.hash)?;
        let sidecar = Sidecar {
            hash: photo.hash,
            original_filename: photo.source.file_name().unwrap_or_default().to_string_lossy().into_owned(),
            imported_at: imported_at.to_string(),
            ..Default::default()
        };
        sidecar::write(&dest, &sidecar)?;
        self.cache.ensure_thumb(&dest, &sidecar.hash);
        let stamp = self.stamp(&dest);
        self.index.upsert(&IndexRow::new(relative_path(vault, &dest), sidecar, photo.info, stamp))
    }
}

/// `YYYY/YYYY-MM-DD <source name>`, dated by the batch's earliest capture, else today.
/// A folder that already exists is never reused: the new one gets ` 2`, ` 3`….
fn new_folder(vault: &Path, source: &Path, photos: &[NewPhoto]) -> PathBuf {
    let date = photos
        .iter()
        .filter_map(|p| p.info.captured_at.as_deref().and_then(|d| d.get(..10)))
        .min()
        .map(String::from)
        .unwrap_or_else(dates::today);
    let name = format!("{date} {}", source.file_name().unwrap_or_default().to_string_lossy());
    let year = vault.join(&date[..4]);
    let mut dir = year.join(&name);
    for n in 2.. {
        if !dir.exists() {
            break;
        }
        dir = year.join(format!("{name} {n}"));
    }
    dir
}

/// Copy to a hidden temp name, check the copy's hash, then move it into place.
fn copy_verified(source: &Path, dest: &Path, hash: &str) -> Result<()> {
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
    use crate::content_hash;
    use crate::library::test_support::*;
    use crate::vault::edit::Edit;
    use crate::vault::files;
    use crate::vault::sidecar::{self, Sidecar};
    use crate::vault::suggestion::{Status, Suggestion};
    use crate::vault::walk;
    use std::fs;
    use std::path::Path;

    #[test]
    fn copies_verifies_and_dedupes() {
        let (tmp, library) = new_library();
        let source = copy_fixture("source", &tmp.path().join("Press night"));
        let report = library.import(&source, false, |_, _| {}).unwrap();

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
        let again = library.import(&source, false, |_, _| {}).unwrap();
        assert_eq!((again.imported, again.duplicates), (0, 4));
        assert!(!library.vault().path.join(format!("{folder_name} 2")).exists());
    }

    #[test]
    fn deleted_photos_come_back_only_when_asked() {
        let (tmp, library) = new_library();
        let source = copy_fixture("scans", &tmp.path().join("scans"));
        library.import(&source, false, |_, _| {}).unwrap();
        let ids: Vec<i64> = library.assets().unwrap().iter().map(|a| a.id).collect();
        library.edit_assets(&ids[..1], &Edit::Rating(4)).unwrap();
        library.edit_assets(&ids[..2], &Edit::Deleted(true)).unwrap();
        library.delete_for_good(&ids[1..2]).unwrap();

        let again = library.import(&source, false, |_, _| {}).unwrap();
        assert_eq!((again.imported, again.deleted, again.duplicates), (0, 2, ids.len() - 2));
        let back = library.import(&source, true, |_, _| {}).unwrap();
        assert_eq!((back.imported, back.restored, back.deleted), (1, 1, 0));
        let assets = library.assets().unwrap();
        assert!(assets.len() == ids.len() && assets.iter().all(|a| a.deleted_at.is_none()));
        assert_eq!(assets.iter().find(|a| a.id == ids[0]).unwrap().rating, 4);
    }

    #[test]
    fn a_photo_deleted_while_an_import_reads_is_not_copied_again() {
        let (tmp, library) = new_library();
        let source = copy_fixture("scans", &tmp.path().join("scans"));
        library.import(&source, false, |_, _| {}).unwrap();
        let ids: Vec<i64> = library.assets().unwrap().iter().map(|a| a.id).collect();

        let delete_all = |done, _| {
            if done == 1 {
                library.edit_assets(&ids, &Edit::Deleted(true)).unwrap();
            }
        };
        let again = library.import(&source, false, delete_all).unwrap();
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
        library.import(&source, false, |_, _| {}).unwrap();
        let asset = library.assets().unwrap().remove(0);
        let sidecar = sidecar::read(&library.vault().path.join(&asset.path)).unwrap().unwrap();
        let first = records().remove(0);
        assert_eq!(first["importedAt"], sidecar.imported_at);
        assert_eq!(first["source"], source.canonicalize().unwrap().to_str().unwrap());
        assert!(asset.path.starts_with(first["folder"].as_str().unwrap()));
        assert_eq!((&first["imported"], &first["failed"]), (&3.into(), &serde_json::json!([])));

        library.import(&source, false, |_, _| {}).unwrap();
        let empty = records().into_iter().find(|record| record["imported"] == 0).unwrap();
        assert_eq!((&empty["folder"], &empty["duplicates"]), (&serde_json::Value::Null, &3.into()));
    }

    /// ImageIO reads the EXIF and makes the thumbnails, so this only runs on a Mac.
    #[cfg(target_os = "macos")]
    #[test]
    fn reads_exif_and_makes_thumbnails() {
        let (tmp, library) = new_library();
        let source = copy_fixture("source", &tmp.path().join("Press night"));
        library.import(&source, false, |_, _| {}).unwrap();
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
        assert!(library.import(&vault, false, |_, _| {}).is_err());
        assert!(library.import(&vault.join(".fixer"), false, |_, _| {}).is_err());
    }

    #[test]
    fn rebuild_from_vault_alone() {
        let (tmp, library) = new_library();
        let source = copy_fixture("source", &tmp.path().join("Press night"));
        library.import(&source, false, |_, _| {}).unwrap();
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
