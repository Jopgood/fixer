//! Saved views: a filter and search the person named, to open again from the sidebar. Each
//! is `.fixer/views/<id>.json`. What's in it is the page's to apply, so nothing here is read.

use crate::error::{Error, Result};
use crate::vault::{FIXER_DIR, files};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct SavedView {
    pub id: String,
    pub name: String,
    /// The quick filter that's on, or none.
    pub quick: Option<String>,
    pub filter: Vec<Condition>,
    /// As typed in the search field.
    pub search: String,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Condition {
    pub property: String,
    /// An empty one stands for photos with nothing set.
    pub values: Vec<String>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub not: bool,
}

fn record_path(vault: &Path, id: &str) -> Result<PathBuf> {
    files::record_path(&vault.join(FIXER_DIR).join("views"), id)
        .ok_or_else(|| Error::invalid("Not a view id."))
}

/// Saves `view`, giving a new one (empty id) an id. Returns what was saved.
pub fn save(vault: &Path, mut view: SavedView) -> Result<SavedView> {
    if view.id.is_empty() {
        view.id = files::new_id();
    }
    let path = record_path(vault, &view.id)?;
    view.name = view.name.trim().into();
    if view.name.is_empty() {
        return Err(Error::invalid("A view needs a name."));
    }
    files::write_json(&path, &view)?;
    Ok(view)
}

/// Changes only the name: the page may not know every filter in the file.
pub fn rename(vault: &Path, id: &str, name: String) -> Result<SavedView> {
    save(vault, SavedView { name, ..load(vault, id)? })
}

/// Returns what was removed, to save again if the person changes their mind.
pub fn remove(vault: &Path, id: &str) -> Result<SavedView> {
    let view = load(vault, id)?;
    fs::remove_file(record_path(vault, id)?)?;
    Ok(view)
}

fn load(vault: &Path, id: &str) -> Result<SavedView> {
    files::read_json(&record_path(vault, id)?)?
        .ok_or_else(|| Error::invalid("That view isn't in this vault."))
}

/// By name.
pub fn load_all(vault: &Path) -> Result<Vec<SavedView>> {
    let mut views: Vec<SavedView> = files::read_json_dir(&vault.join(FIXER_DIR).join("views"))?;
    views.sort_by_cached_key(|view| view.name.to_lowercase());
    Ok(views)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn saved_loaded_and_removed() {
        let dir = tempfile::tempdir().unwrap();
        let vault = dir.path();
        let named = |name: &str| SavedView { name: name.into(), ..Default::default() };
        let condition =
            Condition { property: "collection".into(), values: vec![String::new()], ..Default::default() };
        let to_sort = save(vault, SavedView { filter: vec![condition], ..named(" To sort ") }).unwrap();
        assert_eq!(to_sort.name, "To sort");
        let best = save(vault, named("best")).unwrap();
        assert_eq!(load_all(vault).unwrap(), [best.clone(), to_sort.clone()]);

        assert_eq!(remove(vault, &best.id).unwrap(), best);
        assert_eq!(load_all(vault).unwrap(), [to_sort]);
        assert!(save(vault, named(" ")).is_err());
        assert!(save(vault, SavedView { id: "../x".into(), ..named("x") }).is_err());
        assert!(remove(vault, "../x").is_err());
        assert!(remove(vault, &best.id).is_err());
    }

    #[test]
    fn renaming_and_restoring_keep_filters_from_another_version() {
        let dir = tempfile::tempdir().unwrap();
        let vault = dir.path();
        let condition = Condition { property: "later".into(), values: vec!["x".into()], not: true };
        let view = SavedView {
            name: "Old".into(),
            quick: Some("later".into()),
            filter: vec![condition],
            ..Default::default()
        };
        let view = save(vault, view).unwrap();

        let renamed = rename(vault, &view.id, " New ".into()).unwrap();
        assert_eq!(renamed, SavedView { name: "New".into(), ..view.clone() });
        assert!(rename(vault, &view.id, " ".into()).is_err());

        let removed = remove(vault, &view.id).unwrap();
        assert!(rename(vault, &view.id, "Gone".into()).is_err());
        save(vault, removed).unwrap();
        assert_eq!(load_all(vault).unwrap(), [renamed]);
    }
}
