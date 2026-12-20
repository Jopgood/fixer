//! The vaults opened on this Mac, newest first, for the welcome screen. Kept in the
//! app's own settings file, not in any vault.

use crate::error::Result;
use crate::vault::{Vault, files};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

const LIMIT: usize = 10;

#[derive(Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
struct AppSettings {
    recent_vaults: Vec<String>,
}

fn settings_path(app_dir: &Path) -> PathBuf {
    app_dir.join("settings.json")
}

fn load(app_dir: &Path) -> AppSettings {
    files::read_json(&settings_path(app_dir)).ok().flatten().unwrap_or_default()
}

/// Recent vaults that are still there.
pub fn list(app_dir: &Path) -> Vec<String> {
    load(app_dir).recent_vaults.into_iter().filter(|path| Vault::exists_at(Path::new(path))).collect()
}

pub fn remember(app_dir: &Path, vault: &Path) -> Result<()> {
    let mut settings = load(app_dir);
    let path = vault.to_string_lossy().into_owned();
    settings.recent_vaults.retain(|recent| *recent != path);
    settings.recent_vaults.insert(0, path);
    settings.recent_vaults.truncate(LIMIT);
    files::write_json(&settings_path(app_dir), &settings)
}

pub fn forget(app_dir: &Path, vault: &str) -> Result<()> {
    let mut settings = load(app_dir);
    settings.recent_vaults.retain(|recent| recent != vault);
    files::write_json(&settings_path(app_dir), &settings)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn newest_first_without_repeats_or_missing_vaults() {
        let tmp = tempfile::tempdir().unwrap();
        let app = tmp.path().join("app");
        let (a, b) = (tmp.path().join("A"), tmp.path().join("B"));
        Vault::create(&a).unwrap();
        Vault::create(&b).unwrap();
        for vault in [&a, &b, &a] {
            remember(&app, vault).unwrap();
        }
        let path = |p: &Path| p.to_string_lossy().into_owned();
        assert_eq!(list(&app), [path(&a), path(&b)]);
        std::fs::remove_dir_all(&b).unwrap();
        assert_eq!(list(&app), [path(&a)]);
        forget(&app, &path(&a)).unwrap();
        assert!(list(&app).is_empty());
    }
}
