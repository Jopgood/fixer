//! Rolls as the library sees them: made from a folder by a person, with each frame's
//! sidecar pointing at the roll, and frames reindexed when the roll changes.

use super::Library;
use crate::error::{Error, Result};
use crate::media::{self, Kind};
use crate::vault::roll::{self, Roll};
use crate::vault::{files, sidecar, walk};
use serde::Serialize;
use std::path::PathBuf;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RollWithCount {
    #[serde(flatten)]
    pub roll: Roll,
    pub count: i64,
}

impl Library {
    /// Newest first, by when shot, else by folder (which starts with the import date).
    pub fn rolls(&self) -> Result<Vec<RollWithCount>> {
        let counts = self.index.roll_counts()?;
        let mut rolls: Vec<_> = roll::load_all(&self.vault.path)?
            .into_values()
            .map(|roll| RollWithCount { count: counts.get(&roll.id).copied().unwrap_or(0), roll })
            .collect();
        rolls.sort_by(|a, b| (&b.roll.shot_from, &b.roll.folder).cmp(&(&a.roll.shot_from, &a.roll.folder)));
        Ok(rolls)
    }

    /// Save the roll file, then reindex its frames, which inherit from it.
    pub fn update_roll(&self, roll: &Roll) -> Result<()> {
        roll::save(&self.vault.path, roll)?;
        for path in self.index.roll_paths(&roll.id)? {
            self.reindex(&self.vault.path.join(path))?;
        }
        Ok(())
    }

    /// Make `folder` (vault-relative) one roll named after it: write the roll file, then
    /// point every photo under it, subfolders included, at the roll, numbering the frames
    /// in path order.
    pub fn make_roll(&self, folder: &str) -> Result<Roll> {
        let root = self.vault.folder(folder)?;
        let mut photos: Vec<PathBuf> =
            walk(&root)?.into_iter().filter(|path| media::kind(path) == Kind::Photo).collect();
        photos.sort();
        if photos.is_empty() {
            return Err(Error::invalid("That folder has no photos."));
        }
        for photo in &photos {
            if !sidecar::read_or_new(photo)?.roll_id.is_empty() {
                return Err(Error::invalid(format!("{} is already on a roll.", photo.display())));
            }
        }
        let roll = Roll {
            id: files::new_id(),
            name: root.file_name().unwrap_or_default().to_string_lossy().into_owned(),
            folder: folder.to_string(),
            ..Default::default()
        };
        // Roll file first: a crash leaves an empty roll, never frames pointing at nothing.
        roll::save(&self.vault.path, &roll)?;
        for (number, photo) in (1..).zip(&photos) {
            self.update_sidecar(photo, |sidecar| {
                sidecar.roll_id = roll.id.clone();
                sidecar.frame_number = Some(number);
            })?;
        }
        Ok(roll)
    }
}

#[cfg(test)]
mod tests {
    use crate::dates::DateSource;
    use crate::library::test_support::*;
    use crate::vault::sidecar;

    #[test]
    fn a_roll_survives_a_rebuild() {
        let (tmp, library) = new_library();
        let report = library.import(&fixtures("scans"), |_, _| {}).unwrap();
        assert_eq!((report.imported, report.other), (3, 0), "{report:?}");
        assert!(library.rolls().unwrap().is_empty(), "import never makes a roll");

        let mut roll = library.make_roll(&report.folder.unwrap()).unwrap();
        assert!(roll.stock.is_empty() && roll.scanned.is_empty(), "a new roll is a draft");
        let assets = library.assets().unwrap();
        let frames: Vec<_> = assets.iter().map(|a| (a.frame_no, a.date_source)).collect();
        // The scans' EXIF dates are scan dates, so the shot date is unknown until the roll says.
        let unknown = DateSource::Unknown;
        assert_eq!(frames, [(Some(1), unknown), (Some(2), unknown), (Some(3), unknown)]);
        assert!(assets.iter().all(|a| a.roll_id.as_deref() == Some(roll.id.as_str())));

        // Fill the roll in and override one frame, the way the app does: files first.
        roll.stock = "Kodak Portra 400".into();
        roll.shot_from = "2026-08".into();
        library.update_roll(&roll).unwrap();
        let two = library.vault().path.join(&assets[1].path);
        let mut frame = sidecar::read(&two).unwrap().unwrap();
        frame.shot_date = "2026-08-14".into();
        sidecar::write(&two, &frame).unwrap();

        let library = reopen_without_index(&tmp, library);
        let got: Vec<_> = library
            .assets()
            .unwrap()
            .into_iter()
            .map(|a| (a.frame_no, a.shot_date, a.date_source, a.set_shot_date))
            .collect();
        let d = |s: &str| Some(s.to_string());
        assert_eq!(
            got,
            [
                (Some(1), d("2026-08"), DateSource::Roll, None),
                (Some(3), d("2026-08"), DateSource::Roll, None),
                (Some(2), d("2026-08-14"), DateSource::Frame, d("2026-08-14")),
            ]
        );
        assert_eq!(library.rolls().unwrap()[0].count, 3);
    }

    #[test]
    fn a_folder_and_its_subfolders_make_one_roll() {
        let (tmp, library) = new_library();
        let source = copy_fixture("source", &tmp.path().join("Press night"));
        let folder = library.import(&source, |_, _| {}).unwrap().folder.unwrap();

        let roll = library.make_roll(&folder).unwrap();
        assert!(folder.ends_with(&roll.name), "named after the folder: {}", roll.name);
        assert_eq!(library.rolls().unwrap().len(), 1);
        // Frames are numbered in path order (a-copy.jpg is a.jpg's twin, imported first).
        let mut frames: Vec<_> = library
            .assets()
            .unwrap()
            .into_iter()
            .map(|a| (a.frame_no, a.original_filename, a.roll_id))
            .collect();
        frames.sort();
        let on_roll = Some(roll.id.clone());
        assert_eq!(
            frames,
            [
                (Some(1), "a-copy.jpg".into(), on_roll.clone()),
                (Some(2), "b.jpg".into(), on_roll.clone()),
                (Some(3), "c.jpg".into(), on_roll),
            ]
        );
        assert!(library.make_roll(&folder).is_err(), "a photo is only ever on one roll");
        assert!(library.make_roll("../outside").is_err());
    }
}
