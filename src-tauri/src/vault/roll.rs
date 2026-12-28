//! Film rolls from vaults made when Fixer had them: `.fixer/rolls/<id>.json`, which a
//! photo's sidecar points to with `fixer:RollID`. Fixer only reads these files. Each roll
//! becomes a collection, and what it said about its photos goes into their sidecars.

use crate::dates;
use crate::error::Result;
use crate::vault::collection::Collection;
use crate::vault::sidecar::Sidecar;
use crate::vault::{FIXER_DIR, files, modified};
use serde::Deserialize;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

#[derive(Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Roll {
    pub id: String,
    pub name: String,
    pub stock: String,
    pub camera: String,
    pub lens: String,
    pub shot_from: String,
    pub shot_to: String,
}

fn path(vault: &Path, id: &str) -> Option<PathBuf> {
    files::record_path(&vault.join(FIXER_DIR).join("rolls"), id)
}

/// `None` if there's no such roll, including for an id that isn't one of ours.
pub fn load(vault: &Path, id: &str) -> Result<Option<Roll>> {
    match path(vault, id) {
        Some(path) => files::read_json(&path),
        None => Ok(None),
    }
}

pub fn changed(vault: &Path, id: &str) -> Option<SystemTime> {
    modified(&path(vault, id)?)
}

impl Roll {
    /// Keeps the roll's id, so every Mac makes the same collection.
    pub fn collection(&self) -> Collection {
        let date = |date: &str| if dates::check_partial(date).is_ok() { date.into() } else { String::new() };
        let name = self.name.trim();
        Collection {
            id: self.id.clone(),
            name: if name.is_empty() { "Untitled".into() } else { name.into() },
            kind: "shoot".into(),
            from: date(&self.shot_from),
            to: date(&self.shot_to),
        }
    }
}

impl Sidecar {
    /// Take what this photo's roll says about it, once: what the person clears later stays clear.
    pub fn leave_roll(&mut self, roll: &Roll) {
        if self.roll_id != roll.id || self.roll_converted {
            return;
        }
        for (own, from_roll) in [
            (&mut self.stock, &roll.stock),
            (&mut self.camera, &roll.camera),
            (&mut self.lens, &roll.lens),
            (&mut self.shot_date, &roll.shot_from),
        ] {
            if own.is_empty() {
                *own = from_roll.trim().into();
            }
        }
        if !self.collections.contains(&roll.id) {
            self.collections.push(roll.id.clone());
        }
        self.roll_converted = true;
    }
}
