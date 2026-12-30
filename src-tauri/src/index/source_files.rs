//! What was last read from files outside the vault, in folders photos are imported from.

use super::Index;
use crate::error::Result;
use crate::vault::linked;
use rusqlite::OptionalExtension;
use std::collections::{HashMap, HashSet};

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

    /// Each file under `folder` that the vault has a copy of, by path.
    pub fn copied_from(&self, folder: &str) -> Result<Vec<(String, SourceFile)>> {
        let conn = self.conn();
        let mut stmt = conn.prepare(
            "SELECT path, stamp, hash, captured_at FROM source_files WHERE substr(path, 1, length(?1)) = ?1
             AND hash IN (SELECT hash FROM assets WHERE deleted_at IS NULL
                          AND substr(path, 1, length(?2)) <> ?2)",
        )?;
        let folder = format!("{}/", folder.trim_end_matches('/'));
        let rows = stmt.query_map([folder, linked::prefix("")], |r| {
            Ok((r.get(0)?, SourceFile { stamp: r.get(1)?, hash: r.get(2)?, captured_at: r.get(3)? }))
        })?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    /// The hash of every file read under `folder`, whether or not it's still there.
    pub fn hashes_in(&self, folder: &str) -> Result<HashSet<String>> {
        let conn = self.conn();
        let mut stmt = conn.prepare(
            "SELECT hash FROM source_files WHERE hash IS NOT NULL AND substr(path, 1, length(?1)) = ?1",
        )?;
        let folder = format!("{}/", folder.trim_end_matches('/'));
        let hashes = stmt.query_map([folder], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?;
        Ok(hashes)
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
