//! Collections: hand-picked groups of photos (a shoot, a trip, an event, a project).
//! The definition lives in `.fixer/collections/<id>.json`; membership lives in each
//! photo's sidecar (`fixer:Collections`), so both survive an index rebuild.

use crate::dates;
use crate::error::{Error, Result};
use crate::vault::{FIXER_DIR, files};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::time::SystemTime;

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Collection {
    pub id: String,
    pub name: String,
    /// `shoot`, `trip`, `event` or `project`.
    pub kind: String,
    /// `YYYY`, `YYYY-MM` or `YYYY-MM-DD`; empty when unknown.
    pub from: String,
    pub to: String,
}

fn dir(vault: &Path) -> PathBuf {
    vault.join(FIXER_DIR).join("collections")
}

/// Saves `collection`, giving a new one (empty id) an id. Returns what was saved.
pub fn save(vault: &Path, mut collection: Collection) -> Result<Collection> {
    if collection.id.is_empty() {
        collection.id = files::new_id();
    }
    let path = files::record_path(&dir(vault), &collection.id)
        .ok_or_else(|| Error::invalid("Not a collection id."))?;
    collection.name = collection.name.trim().into();
    if collection.name.is_empty() {
        return Err(Error::invalid("A collection needs a name."));
    }
    dates::check_partial(&collection.from)?;
    dates::check_partial(&collection.to)?;
    files::write_json(&path, &collection)?;
    Ok(collection)
}

/// Adds a collection unless its id is taken. `changed` is the modified time to give the file.
pub fn add_as_of(vault: &Path, collection: &Collection, changed: Option<SystemTime>) -> Result<()> {
    match files::record_path(&dir(vault), &collection.id) {
        Some(path) if !path.exists() => files::write_json_as_of(&path, collection, changed),
        _ => Ok(()),
    }
}

/// Newest first, then by name.
pub fn load_all(vault: &Path) -> Result<Vec<Collection>> {
    let mut collections: Vec<Collection> = files::read_json_dir(&dir(vault))?;
    collections.sort_by(|a, b| b.from.cmp(&a.from).then_with(|| a.name.cmp(&b.name)));
    Ok(collections)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn save_and_load() {
        let dir = tempfile::tempdir().unwrap();
        let vault = dir.path();
        let saved = save(
            vault,
            Collection {
                name: " Lisbon ".into(),
                kind: "trip".into(),
                from: "2026-05".into(),
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(saved.name, "Lisbon");
        assert!(uuid::Uuid::parse_str(&saved.id).is_ok());
        assert_eq!(load_all(vault).unwrap(), vec![saved.clone()]);
        assert!(save(vault, Collection { name: "".into(), ..Default::default() }).is_err());
        assert!(
            save(vault, Collection { id: "../x".into(), name: "x".into(), ..Default::default() }).is_err()
        );
        assert!(
            save(vault, Collection { name: "x".into(), from: "May".into(), ..Default::default() }).is_err()
        );
    }
}
