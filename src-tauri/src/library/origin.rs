//! Where a photo in the vault was copied from, worked out from the records of imports.

use super::Library;
use crate::error::Result;
use crate::vault::history;
use crate::vault::sidecar;
use serde::Serialize;
use std::path::{Path, PathBuf};

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CopiedFrom {
    /// The file, or the folder it was imported from if that's all that's known.
    pub path: PathBuf,
    pub is_file: bool,
    /// The source may have been removed since.
    pub source_id: Option<String>,
}

impl Library {
    /// `None` for a photo no record covers, such as one put in the vault by hand.
    pub fn copied_from(&self, id: i64) -> Result<Option<CopiedFrom>> {
        let photo = self.index.path_of(id)?;
        let imported_at = sidecar::read_or_new(&self.vault.path.join(&photo))?.imported_at;
        let mut imports = history::imports::<serde::de::IgnoredAny>(&self.vault.path)?;
        // A source's folder can take photos from several imports.
        imports.sort_by_key(|import| import.imported_at != imported_at);
        for import in &imports {
            let within = import.folders.iter().find_map(|dir| Path::new(&photo).strip_prefix(dir).ok());
            if let Some(within) = within {
                return Ok(Some(CopiedFrom {
                    path: import.source.join(within),
                    is_file: true,
                    source_id: import.source_id.clone(),
                }));
            }
        }
        let import = imports.into_iter().next().filter(|import| import.imported_at == imported_at);
        Ok(import.map(|import| CopiedFrom {
            path: import.source,
            is_file: false,
            source_id: import.source_id,
        }))
    }
}
