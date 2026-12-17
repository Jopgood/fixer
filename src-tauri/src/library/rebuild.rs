//! Rebuilding the index from the vault alone: photos, sidecars and roll files.

use super::Library;
use crate::error::Result;
use crate::index::IndexRow;
use crate::media::{self, Kind};
use crate::vault::{relative_path, roll, sidecar, walk};

impl Library {
    /// Throw the index away and rebuild it from the vault. Writes nothing to the vault.
    /// Returns the number of photos indexed.
    pub fn rebuild(&self) -> Result<usize> {
        let rolls = roll::load_all(&self.vault.path)?;
        let mut rows = Vec::new();
        for file in walk(&self.vault.path)? {
            if media::kind(&file) != Kind::Photo {
                continue;
            }
            // A photo added outside Fixer has no sidecar yet: it's hashed, but the vault is left alone.
            let sidecar = sidecar::read_or_new(&file)?;
            self.cache.ensure_thumb(&file, &sidecar.hash);
            let roll = rolls.get(&sidecar.roll_id);
            let info = media::read(&file).unwrap_or_default();
            rows.push(IndexRow::new(relative_path(&self.vault.path, &file), sidecar, info, roll));
        }
        self.index.replace_all(&rows)?;
        Ok(rows.len())
    }
}
