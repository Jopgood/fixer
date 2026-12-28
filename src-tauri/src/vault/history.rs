//! What has been brought into the vault and what has left it for good: one file for each
//! import in `.fixer/imports/`, and in `.fixer/deleted/` one or more for each deletion, with
//! the same `deleted_at`. Written once and never changed, so two Macs can't disagree about one.

use crate::error::Result;
use crate::vault::{FIXER_DIR, files};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::{Path, PathBuf};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Import<R> {
    /// The same as `ImportedAt` in the sidecars of the photos it brought in.
    pub imported_at: String,
    pub source: PathBuf,
    /// Where the photos went, relative to the vault. `None` when there was nothing new.
    pub folder: Option<String>,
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

fn add<T: Serialize>(dir: &Path, record: &T) -> Result<()> {
    files::write_json(&dir.join(format!("{}.json", files::new_id())), record)
}

pub fn add_import<R: Serialize>(vault: &Path, import: &Import<R>) -> Result<()> {
    add(&dir(vault, "imports"), import)
}

pub fn add_deletion(vault: &Path, deletion: &Deletion) -> Result<()> {
    add(&dir(vault, "deleted"), deletion)
}

/// The content hash of every photo ever deleted for good.
pub fn deleted_hashes(vault: &Path) -> Result<HashSet<String>> {
    let deletions = files::read_json_dir::<Deletion>(&dir(vault, "deleted"))?;
    Ok(deletions.into_iter().flat_map(|deletion| deletion.photos).map(|photo| photo.hash).collect())
}
