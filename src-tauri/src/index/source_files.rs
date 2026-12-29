//! What was last read from files outside the vault, in folders photos are imported from.

use super::Index;
use crate::error::Result;
use rusqlite::OptionalExtension;
use std::collections::HashMap;

/// By original filename and when taken: each photo's path, and whether it's in Recently Deleted.
pub type ByNameAndTime = HashMap<(String, String), Vec<(String, bool)>>;

#[derive(Clone, Debug, PartialEq)]
pub struct SourceFile {
    /// `vault::stamp` when it was read; a different one means read it again.
    pub stamp: String,
    pub hash: Option<String>,
    pub captured_at: Option<String>,
}

impl Index {
    /// What's known about the file at `path`, unless it has changed since.
    pub fn source_file(&self, path: &str, stamp: &str) -> Result<Option<SourceFile>> {
        let sql = "SELECT hash, captured_at FROM source_files WHERE path = ?1 AND stamp = ?2";
        let found = self
            .conn()
            .query_row(sql, [path, stamp], |r| {
                Ok(SourceFile { stamp: stamp.into(), hash: r.get(0)?, captured_at: r.get(1)? })
            })
            .optional()?;
        Ok(found)
    }

    pub fn save_source_files(&self, files: &[(String, SourceFile)]) -> Result<()> {
        let mut conn = self.conn();
        let saving = conn.transaction()?;
        for (path, file) in files {
            saving
                .prepare_cached(
                    "INSERT OR REPLACE INTO source_files (path, stamp, hash, captured_at)
                     VALUES (?1, ?2, ?3, ?4)",
                )?
                .execute((path, &file.stamp, &file.hash, &file.captured_at))?;
        }
        Ok(saving.commit()?)
    }

    pub fn by_name_and_time(&self) -> Result<ByNameAndTime> {
        let conn = self.conn();
        let mut stmt = conn.prepare(
            "SELECT original_filename, captured_at, path, deleted_at IS NOT NULL FROM assets
             WHERE captured_at IS NOT NULL AND (deleted_at IS NOT NULL OR original <> 'missing')",
        )?;
        let mut photos = ByNameAndTime::new();
        for row in stmt.query_map([], |r| Ok(((r.get(0)?, r.get(1)?), (r.get(2)?, r.get(3)?))))? {
            let (key, photo) = row?;
            photos.entry(key).or_default().push(photo);
        }
        Ok(photos)
    }
}
