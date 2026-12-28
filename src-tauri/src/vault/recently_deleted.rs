//! When Recently Deleted clears itself out, in `.fixer/recently-deleted.json`.

use crate::error::Result;
use crate::vault::{FIXER_DIR, files};
use serde::{Deserialize, Serialize};
use std::num::NonZeroU32;
use std::path::{Path, PathBuf};

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct RecentlyDeleted {
    /// Days a photo stays there before it goes to the Mac's Trash. `None` is for ever.
    pub clear_after_days: Option<NonZeroU32>,
}

fn path(vault: &Path) -> PathBuf {
    vault.join(FIXER_DIR).join("recently-deleted.json")
}

/// An unreadable file means nothing is cleared.
pub fn load(vault: &Path) -> RecentlyDeleted {
    files::read_json(&path(vault))
        .inspect_err(|e| eprintln!("{}: {e}", path(vault).display()))
        .ok()
        .flatten()
        .unwrap_or_default()
}

pub fn save(vault: &Path, settings: &RecentlyDeleted) -> Result<()> {
    files::write_json(&path(vault), settings)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clears_nothing_unless_a_readable_file_says_so() {
        let tmp = tempfile::tempdir().unwrap();
        assert_eq!(load(tmp.path()).clear_after_days, None);
        let settings = RecentlyDeleted { clear_after_days: NonZeroU32::new(30) };
        save(tmp.path(), &settings).unwrap();
        assert_eq!(load(tmp.path()), settings);
        for broken in ["{ not json", r#"{"clearAfterDays":0}"#, r#"{"clearAfterDays":-1}"#] {
            std::fs::write(path(tmp.path()), broken).unwrap();
            assert_eq!(load(tmp.path()).clear_after_days, None, "{broken}");
        }
    }
}
