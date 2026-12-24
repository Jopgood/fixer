//! The vault: a folder the user chooses, marked with `.fixer/vault.json`. Everything in
//! it is the source of truth: photos, their XMP sidecars, and the records in `.fixer/`.

pub mod collection;
pub mod conflict;
pub mod edit;
pub mod files;
pub mod kit;
pub mod roll;
pub mod sidebar;
pub mod sidecar;
pub mod suggestion;
pub mod versions;

use crate::error::{Error, Result};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

/// Fixer's own folder inside the vault: vault settings and records.
pub const FIXER_DIR: &str = ".fixer";

#[derive(Serialize, Clone, Debug)]
pub struct Vault {
    pub path: PathBuf,
    pub name: String,
    /// Names this vault's index on each Mac, so two vaults never share one.
    pub id: String,
}

/// `.fixer/vault.json`.
#[derive(Serialize, Deserialize)]
struct VaultFile {
    id: String,
    version: u32,
}

fn vault_file(path: &Path) -> PathBuf {
    path.join(FIXER_DIR).join("vault.json")
}

impl Vault {
    pub fn create(path: &Path) -> Result<Vault> {
        let file = vault_file(path);
        if file.exists() {
            return Err(Error::invalid("This folder is already a vault. Open it instead."));
        }
        files::write_json(&file, &VaultFile { id: files::new_id(), version: 1 })?;
        Vault::open(path)
    }

    pub fn open(path: &Path) -> Result<Vault> {
        if !path.exists() {
            return Err(Error::invalid(
                "Fixer can't find this vault. It may have been moved or deleted, or its drive isn't connected.",
            ));
        }
        let file: VaultFile = files::read_json(&vault_file(path))
            .ok()
            .flatten()
            .ok_or_else(|| Error::invalid("This folder is not a Fixer vault."))?;
        Ok(Vault {
            path: path.to_path_buf(),
            name: path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default(),
            id: file.id,
        })
    }

    pub fn exists_at(path: &Path) -> bool {
        vault_file(path).exists()
    }

    /// A vault-relative folder from the page, refused if it could point outside the vault.
    pub fn folder(&self, relative: &str) -> Result<PathBuf> {
        let rel = Path::new(relative);
        if rel.components().any(|c| !matches!(c, Component::Normal(_))) {
            return Err(Error::invalid("Not a vault folder."));
        }
        Ok(self.path.join(rel))
    }
}

/// `file`'s path inside `root`, as the index stores it.
pub fn relative_path(root: &Path, file: &Path) -> String {
    file.strip_prefix(root).unwrap_or(file).to_string_lossy().into_owned()
}

/// Size and modified time, which change whenever the file does; "-" if it's missing.
pub fn stamp(path: &Path) -> String {
    match fs::metadata(path) {
        Ok(meta) => {
            let time = meta.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok());
            format!("{}:{}", meta.len(), time.map_or(0, |t| t.as_nanos()))
        }
        Err(_) => "-".into(),
    }
}

pub fn modified(path: &Path) -> Option<SystemTime> {
    fs::metadata(path).and_then(|meta| meta.modified()).ok()
}

/// Every non-hidden file under `root`, sorted. Hidden entries (`.fixer`, `.DS_Store`,
/// Fixer's temp files) are skipped; symlinks are not followed.
pub fn walk(root: &Path) -> Result<Vec<PathBuf>> {
    let mut files = Vec::new();
    let mut dirs = vec![root.to_path_buf()];
    while let Some(dir) = dirs.pop() {
        for entry in fs::read_dir(&dir)? {
            let entry = entry?;
            // Safe because macOS 14 (the minimum) keeps offloaded iCloud files under their
            // own names; older versions hid them as `.name.icloud`.
            if entry.file_name().to_string_lossy().starts_with('.') {
                continue;
            }
            let file_type = entry.file_type()?;
            if file_type.is_dir() {
                dirs.push(entry.path());
            } else if file_type.is_file() {
                files.push(entry.path());
            }
        }
    }
    files.sort();
    Ok(files)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn create_then_open() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("Fixer Vault");
        let message = |path: &Path| Vault::open(path).unwrap_err().to_string();
        assert!(message(&path).contains("can't find"));
        assert!(message(dir.path()).contains("not a Fixer vault"));
        let made = Vault::create(&path).unwrap();
        assert_eq!(made.name, "Fixer Vault");
        assert!(Vault::exists_at(&path));
        assert_eq!(Vault::open(&path).unwrap().id, made.id);
        assert!(Vault::create(&path).is_err(), "a vault is never made twice");
    }

    #[test]
    fn folders_stay_inside_the_vault() {
        let dir = tempfile::tempdir().unwrap();
        let vault = Vault::create(dir.path()).unwrap();
        assert_eq!(
            vault.folder("2026/2026-10-19 Press night").unwrap(),
            dir.path().join("2026/2026-10-19 Press night")
        );
        for bad in ["../elsewhere", "2026/../../x", "/etc", "./2026"] {
            assert!(vault.folder(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn walk_skips_hidden_files() {
        let dir = tempfile::tempdir().unwrap();
        fs::create_dir_all(dir.path().join("a/.fixer")).unwrap();
        for f in ["a/1.jpg", "a/.DS_Store", "a/.fixer/x.json", "b.jpg"] {
            fs::write(dir.path().join(f), "").unwrap();
        }
        let found: Vec<_> = walk(dir.path()).unwrap().iter().map(|f| relative_path(dir.path(), f)).collect();
        assert_eq!(found, ["a/1.jpg", "b.jpg"]);
    }
}
