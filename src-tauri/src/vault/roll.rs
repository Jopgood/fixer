//! Film rolls. A roll's details live in `.fixer/rolls/<id>.json`; each frame's sidecar
//! points to it with `fixer:RollID`. Frames inherit the roll's fields unless they
//! override them. Rolls are only ever made by a person: nothing is detected.

use crate::dates;
use crate::error::{Error, Result};
use crate::vault::{FIXER_DIR, files};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Roll {
    pub id: String,
    /// Display name; starts as the folder's name.
    pub name: String,
    /// Vault-relative folder the frames were imported into. Never renamed.
    pub folder: String,
    pub stock: String,
    pub format: String,
    pub camera: String,
    pub lens: String,
    /// The speed it was rated at; `None` means box speed.
    pub iso: Option<u32>,
    /// Stops: 1 is pushed one stop, -1 pulled one.
    pub push: i32,
    /// `YYYY`, `YYYY-MM` or `YYYY-MM-DD`; empty when unknown.
    pub shot_from: String,
    pub shot_to: String,
    pub lab: String,
    pub developed: String,
    pub scanned: String,
    pub notes: String,
}

fn dir(vault: &Path) -> PathBuf {
    vault.join(FIXER_DIR).join("rolls")
}

pub fn save(vault: &Path, roll: &Roll) -> Result<()> {
    let path = files::record_path(&dir(vault), &roll.id).ok_or_else(|| Error::invalid("Not a roll id."))?;
    for date in [&roll.shot_from, &roll.shot_to, &roll.developed, &roll.scanned] {
        dates::check_partial(date)?;
    }
    files::write_json(&path, roll)
}

/// `None` if there's no such roll, including for an id that isn't one of ours.
pub fn load(vault: &Path, id: &str) -> Result<Option<Roll>> {
    match files::record_path(&dir(vault), id) {
        Some(path) => files::read_json(&path),
        None => Ok(None),
    }
}

pub fn stamp(vault: &Path, id: &str) -> String {
    files::record_path(&dir(vault), id).map_or_else(|| "-".into(), |path| super::stamp(&path))
}

pub fn load_all(vault: &Path) -> Result<HashMap<String, Roll>> {
    Ok(files::read_json_dir::<Roll>(&dir(vault))?.into_iter().map(|roll| (roll.id.clone(), roll)).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roll_files_round_trip() {
        let tmp = tempfile::tempdir().unwrap();
        let vault = tmp.path();
        assert!(load_all(vault).unwrap().is_empty());
        let roll = Roll {
            id: files::new_id(),
            name: "Roll 1".into(),
            stock: "Kodak Portra 400".into(),
            iso: Some(400),
            shot_from: "2026-08".into(),
            ..Default::default()
        };
        save(vault, &roll).unwrap();
        assert_eq!(load(vault, &roll.id).unwrap(), Some(roll.clone()));
        assert_eq!(load_all(vault).unwrap().get(&roll.id), Some(&roll));

        assert!(save(vault, &Roll { id: "../../evil".into(), ..roll.clone() }).is_err());
        assert!(save(vault, &Roll { shot_from: "Aug".into(), ..roll.clone() }).is_err());
        assert_eq!(load(vault, "../vault").unwrap(), None);
    }
}
