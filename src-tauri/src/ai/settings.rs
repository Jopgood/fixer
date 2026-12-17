//! AI settings, per Mac and per vault, kept beside the index (never in the vault, so
//! turning AI on here doesn't turn it on for another Mac that syncs the vault).

use super::models::MODELS;
use crate::error::Result;
use crate::vault::files;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub enabled: bool,
    pub model: String,
    /// Send the vault's most-used tags so Claude reuses them.
    pub send_tags: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Settings { enabled: false, model: MODELS[0].id.into(), send_tags: true }
    }
}

fn path(index_dir: &Path) -> PathBuf {
    index_dir.join("ai.json")
}

impl Settings {
    /// The saved settings; a missing or unreadable file means AI is off.
    pub fn load(index_dir: &Path) -> Settings {
        files::read_json(&path(index_dir)).ok().flatten().unwrap_or_default()
    }

    pub fn save(&self, index_dir: &Path) -> Result<()> {
        files::write_json(&path(index_dir), self)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn off_by_default_then_saved() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(
            Settings::load(dir.path()),
            Settings { enabled: false, model: "claude-opus-5-5".into(), send_tags: true }
        );
        let settings = Settings { enabled: true, model: "claude-haiku-5-5".into(), send_tags: false };
        settings.save(dir.path()).unwrap();
        assert_eq!(Settings::load(dir.path()), settings);
    }
}
