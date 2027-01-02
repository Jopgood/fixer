//! The order you've dragged the sidebar's rows into, in `.fixer/sidebar.json`, so it
//! follows the vault between Macs. A section you haven't reordered is empty.

use crate::error::Result;
use crate::vault::{FIXER_DIR, files};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

/// Ids, top first. One may name a collection or saved view whose file hasn't synced yet.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct SidebarOrder {
    pub views: Vec<String>,
    pub saved_views: Vec<String>,
    pub collections: Vec<String>,
}

fn path(vault: &Path) -> PathBuf {
    vault.join(FIXER_DIR).join("sidebar.json")
}

/// An unreadable file means the default order: it should never stop a vault opening.
pub fn load(vault: &Path) -> SidebarOrder {
    files::read_json(&path(vault))
        .inspect_err(|e| eprintln!("{}: {e}", path(vault).display()))
        .ok()
        .flatten()
        .unwrap_or_default()
}

pub fn save(vault: &Path, order: &SidebarOrder) -> Result<()> {
    files::write_json(&path(vault), order)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn saved_then_loaded() {
        let tmp = tempfile::tempdir().unwrap();
        assert_eq!(load(tmp.path()), SidebarOrder::default());
        let order = SidebarOrder { collections: vec!["b".into(), "a".into()], ..Default::default() };
        save(tmp.path(), &order).unwrap();
        assert_eq!(load(tmp.path()), order);
    }

    #[test]
    fn a_broken_file_is_the_default_order() {
        let tmp = tempfile::tempdir().unwrap();
        save(tmp.path(), &SidebarOrder::default()).unwrap();
        std::fs::write(path(tmp.path()), "{ not json").unwrap();
        assert_eq!(load(tmp.path()), SidebarOrder::default());
    }
}
