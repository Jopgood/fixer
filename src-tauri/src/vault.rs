//! A vault is a folder the user chooses. Fixer marks it with `.fixer/vault.json`.

use crate::{Res, err};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

pub const FIXER_DIR: &str = ".fixer";

#[derive(Serialize, Deserialize)]
struct VaultFile {
    id: String,
    version: u32,
}

#[derive(Serialize, Clone, Debug)]
pub struct Vault {
    pub path: PathBuf,
    pub name: String,
    pub id: String,
}

fn vault_file(path: &Path) -> PathBuf {
    path.join(FIXER_DIR).join("vault.json")
}

pub fn create(path: &Path) -> Res<Vault> {
    let f = vault_file(path);
    if f.exists() {
        return Err("This folder is already a vault. Open it instead.".into());
    }
    fs::create_dir_all(f.parent().unwrap()).map_err(err)?;
    let vf = VaultFile { id: uuid::Uuid::new_v4().to_string(), version: 1 };
    fs::write(&f, serde_json::to_vec_pretty(&vf).unwrap()).map_err(err)?;
    open(path)
}

pub fn open(path: &Path) -> Res<Vault> {
    let bytes = fs::read(vault_file(path)).map_err(|_| "This folder is not a Fixer vault.".to_string())?;
    let vf: VaultFile = serde_json::from_slice(&bytes).map_err(err)?;
    Ok(Vault {
        path: path.to_path_buf(),
        name: path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default(),
        id: vf.id,
    })
}

#[derive(PartialEq, Debug)]
pub enum Kind {
    Photo,
    Video,
    Other,
}

const PHOTO: &[&str] = &[
    "jpg", "jpeg", "png", "tif", "tiff", "heic", "heif", "hif", "webp", "dng", "arw", "srf", "sr2", "cr2",
    "cr3", "crw", "nef", "nrw", "raf", "orf", "rw2", "pef", "srw", "x3f", "3fr", "iiq", "erf", "mos", "rwl",
];
const VIDEO: &[&str] =
    &["mov", "mp4", "m4v", "avi", "mts", "m2ts", "3gp", "mkv", "wmv", "mpg", "mpeg", "webm"];

pub fn kind(path: &Path) -> Kind {
    let ext = path.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    if PHOTO.contains(&ext.as_str()) {
        Kind::Photo
    } else if VIDEO.contains(&ext.as_str()) {
        Kind::Video
    } else {
        Kind::Other
    }
}

/// Every non-hidden file under `root`, sorted. Hidden entries (`.fixer`, `.DS_Store`,
/// our temp files) are skipped; symlinks are not followed.
pub fn walk(root: &Path) -> Res<Vec<PathBuf>> {
    let mut out = Vec::new();
    let mut stack = vec![root.to_path_buf()];
    while let Some(dir) = stack.pop() {
        for entry in fs::read_dir(&dir).map_err(err)? {
            let entry = entry.map_err(err)?;
            if entry.file_name().to_string_lossy().starts_with('.') {
                continue;
            }
            let ft = entry.file_type().map_err(err)?;
            if ft.is_dir() {
                stack.push(entry.path());
            } else if ft.is_file() {
                out.push(entry.path());
            }
        }
    }
    out.sort();
    Ok(out)
}

/// Write beside the target then swap it in, so a crash never leaves a half-written file.
pub fn write_atomic(path: &Path, bytes: &[u8]) -> Res<()> {
    let tmp = path.with_file_name(format!(".{}.fixer-tmp", path.file_name().unwrap().to_string_lossy()));
    fs::write(&tmp, bytes).map_err(err)?;
    fs::rename(&tmp, path).map_err(err)
}
