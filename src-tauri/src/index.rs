//! The local SQLite index and thumbnails for one vault on this Mac. Lives outside the
//! vault and can always be rebuilt from it.

use crate::roll::{self, Roll};
use crate::sidecar::{self, Sidecar};
use crate::{Res, err, media, vault};
use rusqlite::{Connection, OptionalExtension, params};
use serde::Serialize;
use std::collections::HashMap;
use std::path::{Path, PathBuf};

/// Bump when the tables change: an older index is dropped and rebuilt from the vault.
const SCHEMA: i32 = 5;

pub struct Index {
    conn: Connection,
    dir: PathBuf,
    /// True when the index was just created or its schema was out of date: rebuild it.
    pub stale: bool,
}

/// One photo as the index stores it.
pub struct Row {
    /// Relative to the vault, `/`-separated.
    pub path: String,
    pub sc: Sidecar,
    pub info: media::Info,
    pub shot_date: Option<String>,
    pub date_source: &'static str,
}

impl Row {
    pub fn new(path: String, sc: Sidecar, info: media::Info, roll: Option<&Roll>) -> Row {
        let (shot_date, date_source) = roll::shot_date(&sc, roll, info.captured_at.as_deref());
        Row { path, sc, info, shot_date, date_source }
    }
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Asset {
    pub id: i64,
    pub path: String,
    pub original_filename: String,
    pub thumb: Option<String>,
    pub favorite: bool,
    /// From EXIF.
    pub captured_at: Option<String>,
    pub camera: Option<String>,
    pub lens: Option<String>,
    pub width: Option<i64>,
    pub height: Option<i64>,
    pub roll_id: Option<String>,
    pub frame_no: Option<i64>,
    /// Effective shot date and where it came from (`frame`, `roll`, `exif`, `unknown`).
    pub shot_date: Option<String>,
    pub date_source: String,
    /// What this frame overrides; `None` means it inherits.
    pub set_shot_date: Option<String>,
    pub set_camera: Option<String>,
    pub set_lens: Option<String>,
    pub rating: i32,
    pub title: Option<String>,
    pub tags: Vec<String>,
    pub collections: Vec<String>,
    pub caption: Option<String>,
    /// Waiting suggestions only.
    pub suggestions: Vec<sidecar::Suggestion>,
}

fn opt(s: &str) -> Option<&str> {
    (!s.is_empty()).then_some(s)
}

impl Index {
    pub fn open(dir: &Path) -> Res<Index> {
        std::fs::create_dir_all(dir.join("thumbs")).map_err(err)?;
        let conn = Connection::open(dir.join("index.sqlite")).map_err(err)?;
        conn.execute_batch("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;").map_err(err)?;
        let version: i32 = conn.pragma_query_value(None, "user_version", |r| r.get(0)).map_err(err)?;
        let stale = version != SCHEMA;
        if stale {
            conn.execute_batch(&format!(
                "DROP TABLE IF EXISTS assets;
                 CREATE TABLE assets (
                   id INTEGER PRIMARY KEY,
                   path TEXT NOT NULL UNIQUE,
                   hash TEXT NOT NULL,
                   original_filename TEXT NOT NULL,
                   imported_at TEXT NOT NULL,
                   favorite INTEGER NOT NULL DEFAULT 0,
                   width INTEGER, height INTEGER,
                   captured_at TEXT, camera TEXT, lens TEXT,
                   roll_id TEXT, frame_no INTEGER,
                   shot_date TEXT, date_source TEXT NOT NULL,
                   set_shot_date TEXT, set_camera TEXT, set_lens TEXT,
                   rating INTEGER NOT NULL DEFAULT 0, title TEXT,
                   -- ponytail: newline-joined, filtered in the UI; a tags table when search needs SQL
                   tags TEXT NOT NULL DEFAULT '', collections TEXT NOT NULL DEFAULT '',
                   -- ponytail: waiting suggestions as JSON; a table if the queue needs SQL
                   caption TEXT, suggestions TEXT NOT NULL DEFAULT '[]');
                 CREATE INDEX assets_hash ON assets(hash);
                 CREATE INDEX assets_roll ON assets(roll_id);
                 PRAGMA user_version = {SCHEMA};"
            ))
            .map_err(err)?;
        }
        Ok(Index { conn, dir: dir.to_path_buf(), stale })
    }

    pub fn upsert(&self, r: &Row) -> Res<()> {
        upsert(&self.conn, r)
    }

    /// Re-read one photo's sidecar, EXIF and roll into the index.
    pub fn reindex(&self, vault_root: &Path, photo: &Path) -> Res<()> {
        let sc = sidecar::read_or_new(photo)?;
        let roll = if sc.roll_id.is_empty() { None } else { roll::load(vault_root, &sc.roll_id)? };
        let info = media::read(photo).unwrap_or_default();
        self.upsert(&Row::new(rel_path(vault_root, photo), sc, info, roll.as_ref()))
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

    pub fn roll_paths(&self, roll_id: &str) -> Res<Vec<String>> {
        let mut stmt = self.conn.prepare("SELECT path FROM assets WHERE roll_id = ?1").map_err(err)?;
        let rows = stmt.query_map([roll_id], |r| r.get(0)).map_err(err)?;
        rows.collect::<Result<_, _>>().map_err(err)
    }

    pub fn roll_counts(&self) -> Res<HashMap<String, i64>> {
        let mut stmt = self
            .conn
            .prepare("SELECT roll_id, COUNT(*) FROM assets WHERE roll_id IS NOT NULL GROUP BY roll_id")
            .map_err(err)?;
        let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?))).map_err(err)?;
        rows.collect::<Result<_, _>>().map_err(err)
    }

    pub fn list(&self) -> Res<Vec<Asset>> {
        let mut stmt = self
            .conn
            .prepare(
                "SELECT id, path, original_filename, hash, favorite, captured_at, camera, lens,
                        width, height, roll_id, frame_no, shot_date, date_source,
                        set_shot_date, set_camera, set_lens, rating, title, tags, collections,
                        caption, suggestions
                 FROM assets ORDER BY COALESCE(shot_date, imported_at), frame_no, path",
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
                    roll_id: r.get(10)?,
                    frame_no: r.get(11)?,
                    shot_date: r.get(12)?,
                    date_source: r.get(13)?,
                    set_shot_date: r.get(14)?,
                    set_camera: r.get(15)?,
                    set_lens: r.get(16)?,
                    rating: r.get(17)?,
                    title: r.get(18)?,
                    tags: r.get::<_, String>(19)?.lines().map(String::from).collect(),
                    collections: r.get::<_, String>(20)?.lines().map(String::from).collect(),
                    caption: r.get(21)?,
                    suggestions: serde_json::from_str(&r.get::<_, String>(22)?).unwrap_or_default(),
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

    /// A screen-sized JPEG for the loupe, made on first view and kept beside the thumbnails.
    /// ponytail: never pruned; add an LRU sweep if the previews folder gets big.
    pub fn preview(&self, photo: &Path, hash: &str) -> Res<PathBuf> {
        let hex = hash.trim_start_matches("blake3:");
        let out = self.dir.join("previews").join(hex.get(..2).unwrap_or("00")).join(format!("{hex}.jpg"));
        if !out.exists() {
            std::fs::create_dir_all(out.parent().unwrap()).map_err(err)?;
            media::thumbnail(photo, &out, 2560)?;
        }
        Ok(out)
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

    /// Throw the index away and rebuild it from the vault's photos, sidecars and roll files.
    /// Writes nothing to the vault. Returns the number of photos indexed.
    pub fn rebuild(&mut self, vault_root: &Path) -> Res<usize> {
        let rolls = roll::load_all(vault_root)?;
        let mut rows = Vec::new();
        for file in vault::walk(vault_root)? {
            if vault::kind(&file) != vault::Kind::Photo {
                continue;
            }
            // A photo added outside Fixer has no sidecar yet: hash it, but leave the vault alone.
            let sc = sidecar::read_or_new(&file)?;
            self.ensure_thumb(&file, &sc.hash);
            let roll = rolls.get(&sc.roll_id);
            let info = media::read(&file).unwrap_or_default();
            rows.push(Row::new(rel_path(vault_root, &file), sc, info, roll));
        }
        let tx = self.conn.transaction().map_err(err)?;
        tx.execute("DELETE FROM assets", []).map_err(err)?;
        for r in &rows {
            upsert(&tx, r)?;
        }
        tx.commit().map_err(err)?;
        self.stale = false;
        Ok(rows.len())
    }
}

fn upsert(conn: &Connection, r: &Row) -> Res<()> {
    let (sc, i) = (&r.sc, &r.info);
    conn.execute(
        "INSERT INTO assets (path, hash, original_filename, imported_at, favorite,
                             width, height, captured_at, camera, lens,
                             roll_id, frame_no, shot_date, date_source,
                             set_shot_date, set_camera, set_lens, rating, title, tags, collections,
                             caption, suggestions)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23)
             ON CONFLICT(path) DO UPDATE SET hash = ?2, original_filename = ?3,
               imported_at = ?4, favorite = ?5, width = ?6, height = ?7,
               captured_at = ?8, camera = ?9, lens = ?10, roll_id = ?11, frame_no = ?12,
               shot_date = ?13, date_source = ?14, set_shot_date = ?15, set_camera = ?16,
               set_lens = ?17, rating = ?18, title = ?19, tags = ?20, collections = ?21,
               caption = ?22, suggestions = ?23",
        params![
            r.path,
            sc.hash,
            sc.original_filename,
            sc.imported_at,
            sc.favorite,
            i.width,
            i.height,
            i.captured_at,
            i.camera,
            i.lens,
            opt(&sc.roll_id),
            sc.frame_number,
            r.shot_date,
            r.date_source,
            opt(&sc.shot_date),
            opt(&sc.camera),
            opt(&sc.lens),
            sc.rating,
            opt(&sc.title),
            sc.tags.join("\n"),
            sc.collections.join("\n"),
            opt(&sc.caption),
            serde_json::to_string(&sc.pending().collect::<Vec<_>>()).unwrap(),
        ],
    )
    .map(|_| ())
    .map_err(err)
}

pub fn rel_path(root: &Path, file: &Path) -> String {
    file.strip_prefix(root).unwrap_or(file).to_string_lossy().into_owned()
}
