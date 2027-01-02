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

pub fn remove(vault: &Path, id: &str) -> Result<()> {
    Ok(fs::remove_file(record_path(vault, id)?)?)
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

        remove(vault, &best.id).unwrap();
        assert_eq!(load_all(vault).unwrap(), [to_sort]);
        assert!(save(vault, named(" ")).is_err());
        assert!(save(vault, SavedView { id: "../x".into(), ..named("x") }).is_err());
        assert!(remove(vault, "../x").is_err());
    }
}
