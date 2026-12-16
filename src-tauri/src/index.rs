//! The local SQLite index and thumbnails for one vault on this Mac. Lives outside the
//! vault and can always be rebuilt from it.

use crate::{Res, err, media, sidecar, vault};
use rusqlite::{Connection, OptionalExtension, params};
use serde::Serialize;
use std::path::{Path, PathBuf};

pub struct Index {
    conn: Connection,
    dir: PathBuf,
}

#[derive(Debug, Clone, Default)]
pub struct Row {
    /// Relative to the vault, `/`-separated.
    pub path: String,
    pub hash: String,
    pub original_filename: String,
    pub imported_at: String,
    pub favorite: bool,
    pub info: media::Info,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Asset {
    pub id: i64,
    pub path: String,
    pub original_filename: String,
    pub thumb: Option<String>,
    pub favorite: bool,
    pub captured_at: Option<String>,
    pub camera: Option<String>,
    pub lens: Option<String>,
    pub width: Option<i64>,
    pub height: Option<i64>,
}

impl Index {
    pub fn open(dir: &Path) -> Res<Index> {
        std::fs::create_dir_all(dir.join("thumbs")).map_err(err)?;
        let conn = Connection::open(dir.join("index.sqlite")).map_err(err)?;
        conn.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA busy_timeout = 5000;
             CREATE TABLE IF NOT EXISTS assets (
               id INTEGER PRIMARY KEY,
               path TEXT NOT NULL UNIQUE,
               hash TEXT NOT NULL,
               original_filename TEXT NOT NULL,
               imported_at TEXT NOT NULL,
               favorite INTEGER NOT NULL DEFAULT 0,
               width INTEGER, height INTEGER,
               captured_at TEXT, camera TEXT, lens TEXT);
             CREATE INDEX IF NOT EXISTS assets_hash ON assets(hash);",
        )
        .map_err(err)?;
        Ok(Index { conn, dir: dir.to_path_buf() })
    }

    pub fn upsert(&self, r: &Row) -> Res<()> {
        upsert(&self.conn, r)
    }

    pub fn has_hash(&self, hash: &str) -> Res<bool> {
        self.conn
            .query_row("SELECT 1 FROM assets WHERE hash = ?1 LIMIT 1", [hash], |_| Ok(()))
            .optional()
            .map(|r| r.is_some())
            .map_err(err)
    }

    pub fn path_of(&self, id: i64) -> Res<String> {
        self.conn.query_row("SELECT path FROM assets WHERE id = ?1", [id], |r| r.get(0)).map_err(err)
    }

    pub fn set_favorite(&self, id: i64, favorite: bool) -> Res<()> {
        self.conn
            .execute("UPDATE assets SET favorite = ?2 WHERE id = ?1", params![id, favorite])
            .map(|_| ())
            .map_err(err)
    }

    pub fn list(&self) -> Res<Vec<Asset>> {
        let mut stmt = self
            .conn
            .prepare(
                "SELECT id, path, original_filename, hash, favorite, captured_at, camera, lens,
                        width, height
                 FROM assets ORDER BY COALESCE(captured_at, imported_at), path",
            )
            .map_err(err)?;
        let rows = stmt
            .query_map([], |r| {
                let hash: String = r.get(3)?;
                let thumb = self.thumb_path(&hash);
                Ok(Asset {
                    id: r.get(0)?,
                    path: r.get(1)?,
                    original_filename: r.get(2)?,
                    thumb: thumb.exists().then(|| thumb.to_string_lossy().into_owned()),
                    favorite: r.get(4)?,
                    captured_at: r.get(5)?,
                    camera: r.get(6)?,
                    lens: r.get(7)?,
                    width: r.get(8)?,
                    height: r.get(9)?,
                })
            })
            .map_err(err)?;
        rows.collect::<Result<_, _>>().map_err(err)
    }

    /// Thumbnails are named by content hash: `thumbs/9f/9f2c….jpg`.
    pub fn thumb_path(&self, hash: &str) -> PathBuf {
        let hex = hash.trim_start_matches("blake3:");
        self.dir.join("thumbs").join(hex.get(..2).unwrap_or("00")).join(format!("{hex}.jpg"))
    }

    /// Make the thumbnail if it isn't there yet. A failure only means a blank tile.
    pub fn ensure_thumb(&self, photo: &Path, hash: &str) {
        let out = self.thumb_path(hash);
        if out.exists() {
            return;
        }
        let made = std::fs::create_dir_all(out.parent().unwrap())
            .map_err(err)
            .and_then(|_| media::thumbnail(photo, &out, 512));
        if let Err(e) = made {
            eprintln!("thumbnail: {e}");
        }
    }

    /// Throw the index away and rebuild it from the vault's photos and sidecars.
    /// Writes nothing to the vault. Returns the number of photos indexed.
    pub fn rebuild(&mut self, vault_root: &Path) -> Res<usize> {
        let mut rows = Vec::new();
        for file in vault::walk(vault_root)? {
            if vault::kind(&file) != vault::Kind::Photo {
                continue;
            }
            let sc = sidecar::read(&file)?.unwrap_or_default();
            // A photo added outside Fixer has no sidecar yet: hash it, but leave the vault alone.
            let hash = if sc.hash.is_empty() { crate::import::hash_file(&file)? } else { sc.hash };
            self.ensure_thumb(&file, &hash);
            let name = file.file_name().unwrap().to_string_lossy().into_owned();
            rows.push(Row {
                path: rel_path(vault_root, &file),
                hash,
                original_filename: if sc.original_filename.is_empty() { name } else { sc.original_filename },
                imported_at: sc.imported_at,
                favorite: sc.favorite,
                info: media::read(&file).unwrap_or_default(),
            });
        }
        let tx = self.conn.transaction().map_err(err)?;
        tx.execute("DELETE FROM assets", []).map_err(err)?;
        for r in &rows {
            upsert(&tx, r)?;
        }
        tx.commit().map_err(err)?;
        Ok(rows.len())
    }
}

fn upsert(conn: &Connection, r: &Row) -> Res<()> {
    conn.execute(
        "INSERT INTO assets (path, hash, original_filename, imported_at, favorite,
                                 width, height, captured_at, camera, lens)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
             ON CONFLICT(path) DO UPDATE SET hash = ?2, original_filename = ?3,
               imported_at = ?4, favorite = ?5, width = ?6, height = ?7,
               captured_at = ?8, camera = ?9, lens = ?10",
        params![
            r.path,
            r.hash,
            r.original_filename,
            r.imported_at,
            r.favorite,
            r.info.width,
            r.info.height,
            r.info.captured_at,
            r.info.camera,
            r.info.lens
        ],
    )
    .map(|_| ())
    .map_err(err)
}

pub fn rel_path(root: &Path, file: &Path) -> String {
    file.strip_prefix(root).unwrap_or(file).to_string_lossy().into_owned()
}
