//! The vaults opened on this Mac, newest first, for the welcome screen. Kept in the
//! app's own settings file, not in any vault.

use crate::app_settings::AppSettings;
use crate::error::Result;
use crate::vault::Vault;
use std::path::Path;

const LIMIT: usize = 10;

/// Recent vaults that are still there.
pub fn list(app_dir: &Path) -> Vec<String> {
    AppSettings::load(app_dir)
        .recent_vaults
        .into_iter()
        .filter(|path| Vault::exists_at(Path::new(path)))
        .collect()
}

pub fn remember(app_dir: &Path, vault: &Path) -> Result<()> {
    let path = vault.to_string_lossy().into_owned();
    AppSettings::update(app_dir, |settings| {
        settings.recent_vaults.retain(|recent| *recent != path);
        settings.recent_vaults.insert(0, path);
        settings.recent_vaults.truncate(LIMIT);
    })
}

pub fn forget(app_dir: &Path, vault: &str) -> Result<()> {
    AppSettings::update(app_dir, |settings| settings.recent_vaults.retain(|recent| recent != vault))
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
