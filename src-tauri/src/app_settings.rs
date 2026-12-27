//! The app's own settings on this Mac, kept beside the indexes and never in a vault.

use crate::error::Result;
use crate::vault::files;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, PoisonError};

#[derive(Serialize, Deserialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct AppSettings {
    pub recent_vaults: Vec<String>,
    pub update_automatically: bool,
    /// The version that last ran, to tell when an update has just been installed.
    pub last_version: Option<String>,
    /// The vault that was open when Fixer restarted to update.
    pub reopen_vault: Option<String>,
}

impl Default for AppSettings {
    fn default() -> Self {
        AppSettings {
            recent_vaults: Vec::new(),
            update_automatically: true,
            last_version: None,
            reopen_vault: None,
        }
    }
}

fn path(app_dir: &Path) -> PathBuf {
    app_dir.join("settings.json")
}

impl AppSettings {
    /// The saved settings; a missing or unreadable file means the defaults.
    pub fn load(app_dir: &Path) -> AppSettings {
        files::read_json(&path(app_dir)).ok().flatten().unwrap_or_default()
    }

    /// Change the settings on disk, one change at a time so none is lost to another.
    pub fn update<T>(app_dir: &Path, change: impl FnOnce(&mut AppSettings) -> T) -> Result<T> {
        static WRITING: Mutex<()> = Mutex::new(());
        let _writing = WRITING.lock().unwrap_or_else(PoisonError::into_inner);
        let mut settings = AppSettings::load(app_dir);
        let result = change(&mut settings);
        files::write_json(&path(app_dir), &settings)?;
        Ok(result)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn settings_from_before_updates_keep_their_vaults() {
        let old: AppSettings = serde_json::from_str(r#"{"recentVaults":["/A"]}"#).unwrap();
        assert_eq!(old, AppSettings { recent_vaults: vec!["/A".into()], ..Default::default() });
        assert!(old.update_automatically);
    }
}
