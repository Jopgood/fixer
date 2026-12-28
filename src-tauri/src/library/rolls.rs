//! Turning the rolls in an older vault into collections.

use super::Library;
use crate::error::Result;
use crate::vault::{collection, modified, roll, sidecar};

impl Library {
    /// Convert each photo still on a roll whose file is here; a roll that hasn't synced yet
    /// waits for the next sync. Returns how many photos changed.
    pub(super) fn convert_rolls(&self) -> Result<usize> {
        let root = &self.vault.path;
        let mut converted = 0;
        for (id, photos) in self.index.on_rolls()? {
            let roll = match roll::load(root, &id) {
                Ok(Some(roll)) if roll.id == id => roll,
                Ok(_) => continue,
                Err(e) => {
                    eprintln!("roll {id}: {e}");
                    continue;
                }
            };
            let added = {
                let _editing = self.lock_edits();
                // As old as the roll, so it never replaces one renamed on another Mac.
                collection::add_as_of(root, &roll.collection(), roll::changed(root, &id))
            };
            if let Err(e) = added {
                eprintln!("roll {id}: {e}");
                continue;
            }
            for photo in photos.iter().map(|path| root.join(path)) {
                let left = self.update_sidecar_as_of(&photo, |sidecar| {
                    sidecar.leave_roll(&roll);
                    // This isn't an edit, so it mustn't win over one made on another Mac.
                    modified(&sidecar::path_for(&photo))
                });
                match left {
                    Ok(_) => converted += 1,
                    Err(e) => eprintln!("{}: {e}", photo.display()),
                }
            }
        }
        Ok(converted)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::dates::DateSource;
    use crate::index::Asset;
    use crate::library::ImportOptions;
    use crate::library::SyncReport;
    use crate::library::test_support::*;
    use crate::vault::edit::Edit;
    use crate::vault::{FIXER_DIR, files};
    use std::fs;
    use std::path::PathBuf;
    use std::time::Duration;

    const ID: &str = "0b0f3f0e-6f0e-4a7e-9d6b-0a3f5f0c1a11";
    const ROLL: &str = r#"{
        "id": "0b0f3f0e-6f0e-4a7e-9d6b-0a3f5f0c1a11", "name": "Boston", "folder": "2026/Boston",
        "stock": "Kodak Portra 400", "format": "35mm", "camera": "Nikon FM2", "lens": "50mm",
        "iso": 800, "push": 1, "shotFrom": "2026-08", "shotTo": "2026-09", "lab": "A lab",
        "developed": "", "scanned": "2026-10", "notes": "Pushed a stop"
    }"#;

    /// Three scans on a roll whose file is written by `write_roll`. The last frame has its
    /// own date and camera.
    fn older_vault() -> (tempfile::TempDir, Library, Vec<PathBuf>) {
        let (tmp, library) = new_library();
        library.import(&fixtures("scans"), &ImportOptions::default(), |_, _| {}).unwrap();
        let photos: Vec<_> =
            library.assets().unwrap().iter().map(|a| library.vault().path.join(&a.path)).collect();
        for (i, photo) in photos.iter().enumerate() {
            let mut sidecar = sidecar::read(photo).unwrap().unwrap();
            sidecar.roll_id = ID.into();
            if i == 2 {
                sidecar.shot_date = "2026-08-14".into();
                sidecar.camera = "Olympus OM-1".into();
            }
            sidecar::write(photo, &sidecar).unwrap();
        }
        (tmp, library, photos)
    }

    fn write_roll(library: &Library) -> PathBuf {
        let path = library.vault().path.join(FIXER_DIR).join("rolls").join(format!("{ID}.json"));
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, ROLL).unwrap();
        path
    }

    fn facts(asset: &Asset) -> [Option<&str>; 4] {
        [&asset.stock, &asset.set_camera, &asset.set_lens, &asset.shot_date].map(|v| v.as_deref())
    }

    #[test]
    fn a_roll_becomes_a_collection() {
        let (tmp, library, photos) = older_vault();
        let roll_file = write_roll(&library);
        let before = modified(&sidecar::path_for(&photos[0]));
        library.sync(|_, _| {}).unwrap();

        let check = |library: &Library| {
            let assets = library.assets().unwrap();
            let boston = [Some("Kodak Portra 400"), Some("Nikon FM2"), Some("50mm"), Some("2026-08")];
            let own = [Some("Kodak Portra 400"), Some("Olympus OM-1"), Some("50mm"), Some("2026-08-14")];
            assert_eq!(assets.iter().map(facts).collect::<Vec<_>>(), [boston, boston, own]);
            assert!(assets.iter().all(|a| a.collections == [ID] && a.date_source == DateSource::Set));
            let collections = library.collections().unwrap();
            assert_eq!(collections.len(), 1);
            let boston = &collections[0];
            assert_eq!(
                [&boston.id, &boston.name, &boston.from, &boston.to],
                [ID, "Boston", "2026-08", "2026-09"]
            );
        };
        check(&library);
        assert_eq!(fs::read_to_string(&roll_file).unwrap(), ROLL, "the roll's file is left alone");
        assert_eq!(modified(&sidecar::path_for(&photos[0])), before, "converting isn't an edit");
        assert_eq!(library.sync(|_, _| {}).unwrap(), SyncReport::default());
        check(&reopen_without_index(&tmp, library));
    }

    #[test]
    fn converts_only_once() {
        let (tmp, library, _) = older_vault();
        write_roll(&library);
        library.sync(|_, _| {}).unwrap();
        let id = library.assets().unwrap()[0].id;
        for edit in [Edit::Stock("".into()), Edit::ShotDate("".into()), Edit::RemoveFromCollection(ID.into())]
        {
            library.edit_assets(&[id], &edit).unwrap();
        }
        let library = reopen_without_index(&tmp, library);
        let cleared: Vec<_> =
            library.assets().unwrap().into_iter().filter(|a| a.collections.is_empty()).collect();
        assert_eq!(cleared.len(), 1);
        // The file's date is still the scan's, whatever the photo's stock says now.
        assert_eq!(facts(&cleared[0]), [None, Some("Nikon FM2"), Some("50mm"), None]);
        assert_eq!(cleared[0].date_source, DateSource::Unknown);
    }

    #[test]
    fn waits_for_a_roll_that_has_not_synced() {
        let (_tmp, library, _) = older_vault();
        library.sync(|_, _| {}).unwrap();
        assert_eq!(library.sync(|_, _| {}).unwrap(), SyncReport::default());
        assert!(library.assets().unwrap().iter().all(|a| a.collections.is_empty()));
        let dates: Vec<_> = library.assets().unwrap().into_iter().map(|a| a.shot_date).collect();
        assert_eq!(dates, [Some("2026-08-14".into()), None, None], "not the scan's date");

        write_roll(&library);
        assert_eq!(library.sync(|_, _| {}).unwrap().changed, 3);
        assert!(library.assets().unwrap().iter().all(|a| a.collections == [ID]));
    }

    #[test]
    fn a_roll_that_cannot_be_saved_does_not_stop_the_sync() {
        let (_tmp, library, _) = older_vault();
        write_roll(&library);
        let collections = library.vault().path.join(FIXER_DIR).join("collections");
        fs::write(&collections, "in the way").unwrap();
        assert_eq!(library.sync(|_, _| {}).unwrap(), SyncReport { changed: 3, merged: 0 });
        assert!(library.assets().unwrap().iter().all(|a| a.collections.is_empty()));

        fs::remove_file(&collections).unwrap();
        library.sync(|_, _| {}).unwrap();
        assert!(library.assets().unwrap().iter().all(|a| a.collections == [ID]));
    }

    #[test]
    fn a_collection_already_here_is_kept() {
        let (_tmp, library, _) = older_vault();
        write_roll(&library);
        let renamed = collection::Collection { id: ID.into(), name: "Autumn".into(), ..Default::default() };
        library.save_collection(renamed.clone()).unwrap();
        library.sync(|_, _| {}).unwrap();
        assert_eq!(library.collections().unwrap(), [renamed]);
    }

    #[test]
    fn an_edit_made_on_a_mac_that_has_not_converted_wins() {
        let (tmp, library, photos) = older_vault();
        write_roll(&library);
        let mut theirs = sidecar::read(&photos[0]).unwrap().unwrap();
        library.sync(|_, _| {}).unwrap();
        let other_mac = Library::open(library.vault().clone(), &tmp.path().join("index-b")).unwrap();
        other_mac.sync(|_, _| {}).unwrap();

        std::thread::sleep(Duration::from_millis(20));
        theirs.rating = 5;
        sidecar::write(&photos[0].with_file_name("copy 2.jpg"), &theirs).unwrap();
        library.sync(|_, _| {}).unwrap();
        let ours = sidecar::read(&photos[0]).unwrap().unwrap();
        assert_eq!((ours.rating, ours.stock.as_str()), (5, "Kodak Portra 400"));
        assert_eq!(ours.collections, [ID]);
        assert_eq!(other_mac.sync(|_, _| {}).unwrap().changed, 1);
        assert_eq!(
            files::read_json_dir::<collection::Collection>(&library.vault().path.join(".fixer/collections"))
                .unwrap()
                .len(),
            1
        );
    }
}
