//! What has been brought into the vault and what has left it for good: one file for each
//! import in `.fixer/imports/`, and in `.fixer/deleted/` one or more for each deletion, with
//! the same `deleted_at`. Only the Mac that made one adds to it, so two Macs can't disagree
//! about one.

use crate::error::Result;
use crate::trash;
use crate::vault::{FIXER_DIR, files};
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Import<R> {
    /// The same as `ImportedAt` in the sidecars of the photos it brought in.
    pub imported_at: String,
    pub source: PathBuf,
    /// The source it was a sync of; `None` for a one-off import.
    #[serde(default)]
    pub source_id: Option<String>,
    /// Where the photos went, relative to the vault.
    #[serde(default)]
    pub folders: Vec<String>,
    /// When the newest photo it looked at was taken. `None` until it has finished.
    #[serde(default)]
    pub latest: Option<String>,
    /// Its photos were linked before, and were copied in place of their links.
    #[serde(default)]
    pub replaced_links: bool,
    #[serde(flatten)]
    pub report: R,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Deletion {
    pub deleted_at: String,
    pub photos: Vec<DeletedPhoto>,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeletedPhoto {
    pub hash: String,
    pub original_filename: String,
    /// When it went into Recently Deleted.
    pub removed_at: String,
}

fn dir(vault: &Path, kind: &str) -> PathBuf {
    vault.join(FIXER_DIR).join(kind)
}

fn new_record(vault: &Path, kind: &str) -> PathBuf {
    dir(vault, kind).join(format!("{}.json", files::new_id()))
}

/// Where to `save_import` a new one, as often as it needs while it runs.
pub fn new_import(vault: &Path) -> PathBuf {
    new_record(vault, "imports")
}

pub fn save_import<R: Serialize>(record: &Path, import: &Import<R>) -> Result<()> {
    files::write_json(record, import)
}

/// Every import, newest first.
pub fn imports<R: DeserializeOwned>(vault: &Path) -> Result<Vec<Import<R>>> {
    let mut imports: Vec<Import<R>> = files::read_json_dir(&dir(vault, "imports"))?;
    imports.sort_by(|a, b| b.imported_at.cmp(&a.imported_at));
    Ok(imports)
}

pub fn add_deletion(vault: &Path, deletion: &Deletion) -> Result<()> {
    files::write_json(&new_record(vault, "deleted"), deletion)
}

/// The content hash of every photo deleted for good, but for those forgotten since.
pub fn deleted_hashes(vault: &Path) -> Result<HashSet<String>> {
    let deletions = files::read_json_dir::<Deletion>(&dir(vault, "deleted"))?;
    Ok(deletions.into_iter().flat_map(|deletion| deletion.photos).map(|photo| photo.hash).collect())
}

/// Take photos out of the records of deletions. A record left with none goes to the Mac's Trash.
pub fn forget_deletions(vault: &Path, forget: impl Fn(&str) -> bool) -> Result<()> {
    let dir = dir(vault, "deleted");
    if !dir.exists() {
        return Ok(());
    }
    for entry in fs::read_dir(dir)? {
        let path = entry?.path();
        if !files::is_record(&path) {
            continue;
        }
        let Some(mut deletion) = files::read_json::<Deletion>(&path)? else { continue };
        let before = deletion.photos.len();
        deletion.photos.retain(|photo| !forget(&photo.hash));
        if deletion.photos.is_empty() {
            trash::put(&path)?;
        } else if deletion.photos.len() < before {
            files::write_json(&path, &deletion)?;
        }
    }
    Ok(())
}
