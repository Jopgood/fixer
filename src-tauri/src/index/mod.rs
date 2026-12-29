//! The local SQLite index for one vault on this Mac. It lives outside the vault and can
//! always be rebuilt from it: nothing here is the only copy of anything.

mod asset;
mod cache;
mod source_files;

pub use asset::{Asset, DeletedRow, IndexRow, Link, LinkedRow};
pub use cache::Cache;
pub use source_files::{ByNameAndTime, SourceFile};

use crate::error::Result;
use crate::media::{Info, Look};
use crate::vault::linked::{self, Original};
use crate::vault::review::Review;
use rusqlite::{Connection, OptionalExtension, Row, named_params};
use std::collections::HashMap;
use std::path::Path;
use std::sync::{Mutex, MutexGuard, PoisonError};

/// Bump when the assets table changes: an older one is dropped and rebuilt from the vault.
const SCHEMA_VERSION: i32 = 14;

const SCHEMA: &str = "
    DROP TABLE IF EXISTS assets;
    CREATE TABLE assets (
      id INTEGER PRIMARY KEY,
      path TEXT NOT NULL UNIQUE,
      hash TEXT NOT NULL,
      original_filename TEXT NOT NULL,
      imported_at TEXT NOT NULL,
      favorite INTEGER NOT NULL DEFAULT 0,
      -- set while the photo is in Recently Deleted
      deleted_at TEXT,
      -- unset for a photo nobody has decided about in a review
      review TEXT, reviewed_at TEXT,
      width INTEGER, height INTEGER,
      captured_at TEXT, camera TEXT, lens TEXT,
      stock TEXT,
      -- 1 when captured_at, camera and lens are the scanner's
      on_film INTEGER NOT NULL,
      -- set while the photo is still on a roll from an older vault
      roll_id TEXT,
      shot_date TEXT, date_source TEXT NOT NULL,
      set_shot_date TEXT, set_camera TEXT, set_lens TEXT,
      rating INTEGER NOT NULL DEFAULT 0, title TEXT,
      -- newline-joined and filtered in the UI; move to a tags table when search needs SQL
      tags TEXT NOT NULL DEFAULT '', collections TEXT NOT NULL DEFAULT '',
      -- waiting suggestions as JSON; move to a table if the queue needs SQL
      caption TEXT, suggestions TEXT NOT NULL DEFAULT '[]',
      -- `vault::stamp` when the row was last read; a different one means read it again
      stamp TEXT NOT NULL DEFAULT '',
      -- For linked photos. The state and size are what this Mac last saw, so not in the sidecar.
      file_stamp TEXT, original TEXT NOT NULL, original_size INTEGER);
    CREATE INDEX assets_hash ON assets(hash);
    -- Smart search's image vectors, by content hash so a rebuild keeps them.
    -- scanned whole in Rust; move to sqlite-vec if a library outgrows ~100k photos.
    CREATE TABLE IF NOT EXISTS embeddings (hash TEXT PRIMARY KEY, vector BLOB NOT NULL);
    -- How each photo looks (`media::Look`), by content hash like the vectors above.
    CREATE TABLE IF NOT EXISTS looks (
      hash TEXT PRIMARY KEY, likeness BLOB NOT NULL, sharpness REAL NOT NULL);
    -- Files in folders photos are imported from, so an unchanged one isn't read again.
    CREATE TABLE IF NOT EXISTS source_files (
      path TEXT PRIMARY KEY, stamp TEXT NOT NULL,
      -- unset until an import has read the whole file
      hash TEXT,
      captured_at TEXT);";

const UPSERT: &str = "
    INSERT INTO assets (path, hash, original_filename, imported_at, favorite, deleted_at, review, reviewed_at,
                        width, height, captured_at, camera, lens, stock, on_film, roll_id, shot_date, date_source,
                        set_shot_date, set_camera, set_lens, rating, title, tags, collections,
                        caption, suggestions, stamp, file_stamp, original)
    VALUES (:path, :hash, :original_filename, :imported_at, :favorite, :deleted_at, :review, :reviewed_at,
            :width, :height, :captured_at, :camera, :lens, :stock, :on_film, :roll_id, :shot_date, :date_source,
            :set_shot_date, :set_camera, :set_lens, :rating, :title, :tags, :collections,
            :caption, :suggestions, :stamp, :file_stamp, :original)
    ON CONFLICT(path) DO UPDATE SET
      hash = excluded.hash, original_filename = excluded.original_filename,
      imported_at = excluded.imported_at, favorite = excluded.favorite,
      deleted_at = excluded.deleted_at, review = excluded.review, reviewed_at = excluded.reviewed_at,
      width = excluded.width, height = excluded.height, captured_at = excluded.captured_at,
      camera = excluded.camera, lens = excluded.lens, stock = excluded.stock,
      on_film = excluded.on_film, roll_id = excluded.roll_id, shot_date = excluded.shot_date,
      date_source = excluded.date_source, set_shot_date = excluded.set_shot_date,
      set_camera = excluded.set_camera, set_lens = excluded.set_lens, rating = excluded.rating,
      title = excluded.title, tags = excluded.tags, collections = excluded.collections,
      caption = excluded.caption, suggestions = excluded.suggestions, stamp = excluded.stamp,
      file_stamp = excluded.file_stamp";

/// Which photo a row is of, however often the index is rebuilt.
pub struct Content {
    pub id: i64,
    pub hash: String,
    pub imported_at: String,
    pub deleted_at: Option<String>,
}

pub struct Index {
    conn: Mutex<Connection>,
}

impl Index {
    pub fn open(dir: &Path) -> Result<Index> {
        std::fs::create_dir_all(dir)?;
        let conn = Connection::open(dir.join("index.sqlite"))?;
        conn.execute_batch("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;")?;
        let version: i32 = conn.pragma_query_value(None, "user_version", |r| r.get(0))?;
        if version != SCHEMA_VERSION {
            conn.execute_batch(SCHEMA)?;
            conn.pragma_update(None, "user_version", SCHEMA_VERSION)?;
        }
        Ok(Index { conn: Mutex::new(conn) })
    }

    pub fn upsert(&self, row: &IndexRow) -> Result<()> {
        upsert(&self.conn(), row)
    }

    /// Each photo's path, and the stamp it was indexed with.
    pub fn stamps(&self) -> Result<HashMap<String, String>> {
        let conn = self.conn();
        let mut stmt = conn.prepare("SELECT path, stamp FROM assets")?;
        let stamps = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<rusqlite::Result<_>>()?;
        Ok(stamps)
    }

    /// Every photo is read again at the next sync.
    pub fn forget_stamps(&self) -> Result<()> {
        self.conn().execute("UPDATE assets SET stamp = ''", [])?;
        Ok(())
    }

    pub fn remove(&self, paths: &[String]) -> Result<()> {
        let conn = self.conn();
        let mut stmt = conn.prepare_cached("DELETE FROM assets WHERE path = ?1")?;
        for path in paths {
            stmt.execute([path])?;
        }
        Ok(())
    }

    /// The photos a source has linked.
    pub fn linked(&self, source_id: &str) -> Result<Vec<LinkedRow>> {
        let conn = self.conn();
        let mut stmt = conn.prepare(
            "SELECT path, hash, file_stamp, captured_at, deleted_at IS NOT NULL, original, original_size
             FROM assets WHERE substr(path, 1, length(?1)) = ?1",
        )?;
        let read = |r: &Row| {
            Ok(LinkedRow {
                path: r.get(0)?,
                hash: r.get(1)?,
                file_stamp: r.get(2)?,
                captured_at: r.get(3)?,
                deleted: r.get(4)?,
                original: Original::parse(&r.get::<_, String>(5)?),
                size: r.get(6)?,
            })
        };
        let rows = stmt.query_map([linked::prefix(source_id)], read)?.collect::<rusqlite::Result<_>>()?;
        Ok(rows)
    }

    /// `size` is kept as it was when it's `None`.
    pub fn set_original(&self, path: &str, original: Original, size: Option<i64>) -> Result<()> {
        let sql =
            "UPDATE assets SET original = ?2, original_size = COALESCE(?3, original_size) WHERE path = ?1";
        self.conn().execute(sql, (path, original.as_str(), size))?;
        Ok(())
    }

    /// Follow a photo to its new path, keeping its id.
    pub fn moved(&self, from: &str, to: &str) -> Result<()> {
        self.conn().execute("UPDATE assets SET path = ?2 WHERE path = ?1", [from, to])?;
        Ok(())
    }

    /// The stamp and file details a photo was last indexed with.
    pub fn indexed(&self, path: &str) -> Result<Option<(String, Info)>> {
        let sql = "SELECT stamp, width, height, captured_at, camera, lens FROM assets WHERE path = ?1";
        let found = self
            .conn()
            .query_row(sql, [path], |r| {
                let info = Info {
                    width: r.get(1)?,
                    height: r.get(2)?,
                    captured_at: r.get(3)?,
                    camera: r.get(4)?,
                    lens: r.get(5)?,
                };
                Ok((r.get(0)?, info))
            })
            .optional()?;
        Ok(found)
    }

    pub fn paths_with_hash(&self, hash: &str) -> Result<Vec<String>> {
        let conn = self.conn();
        let mut stmt = conn.prepare("SELECT path FROM assets WHERE hash = ?1")?;
        let paths = stmt.query_map([hash], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?;
        Ok(paths)
    }

    /// The path of a photo with this content and whether it's in Recently Deleted. One that
    /// isn't comes first. A linked photo whose original is missing doesn't count, so that a
    /// copy of it can be brought in.
    pub fn find_hash(&self, hash: &str) -> Result<Option<(String, bool)>> {
        let found = self
            .conn()
            .query_row(
                "SELECT path, deleted_at IS NOT NULL AS deleted FROM assets
                 WHERE hash = ?1 AND (deleted_at IS NOT NULL OR original <> 'missing')
                 ORDER BY deleted LIMIT 1",
                [hash],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()?;
        Ok(found)
    }

    pub fn deleted(&self) -> Result<Vec<DeletedRow>> {
        let conn = self.conn();
        let mut stmt =
            conn.prepare("SELECT id, path, deleted_at FROM assets WHERE deleted_at IS NOT NULL")?;
        let rows = stmt
            .query_map([], |r| Ok(DeletedRow { id: r.get(0)?, path: r.get(1)?, deleted_at: r.get(2)? }))?
            .collect::<rusqlite::Result<_>>()?;
        Ok(rows)
    }

    /// Vault-relative path of a photo by its id.
    pub fn path_of(&self, id: i64) -> Result<String> {
        Ok(self.conn().query_row("SELECT path FROM assets WHERE id = ?1", [id], |r| r.get(0))?)
    }

    /// The photos still on a roll, by the roll's id.
    pub fn on_rolls(&self) -> Result<HashMap<String, Vec<String>>> {
        let conn = self.conn();
        let mut stmt = conn.prepare("SELECT roll_id, path FROM assets WHERE roll_id IS NOT NULL")?;
        let mut rolls = HashMap::<String, Vec<String>>::new();
        for row in stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))? {
            let (roll, path) = row?;
            rolls.entry(roll).or_default().push(path);
        }
        Ok(rolls)
    }

    /// Every photo, with any in Recently Deleted last.
    pub fn contents(&self) -> Result<Vec<Content>> {
        let conn = self.conn();
        let mut stmt = conn.prepare("SELECT id, hash, imported_at, deleted_at FROM assets ORDER BY id")?;
        let read = |r: &Row| {
            Ok(Content { id: r.get(0)?, hash: r.get(1)?, imported_at: r.get(2)?, deleted_at: r.get(3)? })
        };
        let contents = stmt.query_map([], read)?.collect::<rusqlite::Result<_>>()?;
        Ok(contents)
    }

    /// Whether any photo was imported at this time.
    pub fn has_import(&self, imported_at: &str) -> Result<bool> {
        let query = "SELECT EXISTS (SELECT 1 FROM assets WHERE imported_at = ?1)";
        Ok(self.conn().query_row(query, [imported_at], |r| r.get(0))?)
    }

    /// Every photo, oldest shot first, then in path order.
    pub fn list(&self, cache: &Cache) -> Result<Vec<Asset>> {
        let conn = self.conn();
        let mut stmt =
            conn.prepare("SELECT * FROM assets ORDER BY COALESCE(shot_date, imported_at), path")?;
        let assets = stmt.query_map([], |row| asset(row, cache))?.collect::<rusqlite::Result<_>>()?;
        Ok(assets)
    }

    pub fn get(&self, ids: &[i64], cache: &Cache) -> Result<Vec<Asset>> {
        let conn = self.conn();
        let mut stmt = conn.prepare_cached("SELECT * FROM assets WHERE id = ?1")?;
        let mut assets = Vec::with_capacity(ids.len());
        for id in ids {
            assets.push(stmt.query_row([id], |row| asset(row, cache))?);
        }
        Ok(assets)
    }

    /// Photos smart search hasn't seen yet: id, path and hash.
    pub fn unembedded(&self) -> Result<Vec<(i64, String, String)>> {
        let conn = self.conn();
        let mut stmt = conn.prepare(
            "SELECT id, path, hash FROM assets
             WHERE deleted_at IS NULL AND hash NOT LIKE 'unread:%'
               AND hash NOT IN (SELECT hash FROM embeddings) ORDER BY id",
        )?;
        let rows = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?
            .collect::<rusqlite::Result<_>>()?;
        Ok(rows)
    }

    pub fn set_embedding(&self, hash: &str, vector: &[f32]) -> Result<()> {
        let sql = "INSERT OR REPLACE INTO embeddings (hash, vector) VALUES (?1, ?2)";
        self.conn().execute(sql, (hash, to_blob(vector)))?;
        Ok(())
    }

    /// Every photo's vector, by photo id. Like `unembedded`, not ones in Recently Deleted.
    pub fn embeddings(&self) -> Result<Vec<(i64, Vec<f32>)>> {
        let conn = self.conn();
        let mut stmt = conn.prepare(
            "SELECT a.id, e.vector FROM assets a JOIN embeddings e ON e.hash = a.hash
             WHERE a.deleted_at IS NULL",
        )?;
        let rows = stmt
            .query_map([], |r| Ok((r.get(0)?, from_blob(&r.get::<_, Vec<u8>>(1)?))))?
            .collect::<rusqlite::Result<_>>()?;
        Ok(rows)
    }

    /// The path and hash of each of these photos that hasn't been looked at.
    pub fn without_look(&self, ids: &[i64]) -> Result<Vec<(String, String)>> {
        let conn = self.conn();
        let mut stmt = conn.prepare(
            "SELECT path, hash FROM assets
             WHERE id = ?1 AND hash NOT LIKE 'unread:%' AND hash NOT IN (SELECT hash FROM looks)",
        )?;
        let mut photos = Vec::new();
        for id in ids {
            photos.extend(stmt.query_row([id], |r| Ok((r.get(0)?, r.get(1)?))).optional()?);
        }
        Ok(photos)
    }

    pub fn set_look(&self, hash: &str, look: &Look) -> Result<()> {
        let sql = "INSERT OR REPLACE INTO looks (hash, likeness, sharpness) VALUES (?1, ?2, ?3)";
        self.conn().execute(sql, (hash, to_blob(&look.likeness), look.sharpness))?;
        Ok(())
    }

    /// The looks of those of these photos that have one, in the same order.
    pub fn looks(&self, ids: &[i64]) -> Result<Vec<(i64, Look)>> {
        let conn = self.conn();
        let mut stmt = conn.prepare(
            "SELECT l.likeness, l.sharpness FROM assets a JOIN looks l ON l.hash = a.hash WHERE a.id = ?1",
        )?;
        let mut looks = Vec::new();
        for id in ids {
            let look =
                |r: &Row| Ok(Look { likeness: from_blob(&r.get::<_, Vec<u8>>(0)?), sharpness: r.get(1)? });
            looks.extend(stmt.query_row([id], look).optional()?.map(|look| (*id, look)));
        }
        Ok(looks)
    }

    /// One connection, shared. A panic mid-query can't leave SQLite in a bad state, so a
    /// poisoned lock is still safe to use.
    fn conn(&self) -> MutexGuard<'_, Connection> {
        self.conn.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

fn to_blob(vector: &[f32]) -> Vec<u8> {
    vector.iter().flat_map(|x| x.to_le_bytes()).collect()
}

fn from_blob(bytes: &[u8]) -> Vec<f32> {
    bytes.chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect()
}

fn upsert(conn: &Connection, row: &IndexRow) -> Result<()> {
    let (sidecar, info) = (&row.sidecar, &row.info);
    let pending: Vec<_> = sidecar.pending().collect();
    let original = if linked::is_unread(&sidecar.hash) { Original::OnlineOnly } else { Original::Here };
    conn.execute(
        UPSERT,
        named_params! {
            ":path": row.path,
            ":hash": sidecar.hash,
            ":original_filename": sidecar.original_filename,
            ":imported_at": sidecar.imported_at,
            ":favorite": sidecar.favorite,
            ":deleted_at": non_empty(&sidecar.deleted_at),
            ":review": sidecar.review.as_ref().map(Review::as_str),
            ":reviewed_at": non_empty(&sidecar.reviewed_at),
            ":width": info.width,
            ":height": info.height,
            ":captured_at": info.captured_at,
            ":camera": info.camera,
            ":lens": info.lens,
            ":stock": non_empty(&sidecar.stock),
            ":on_film": sidecar.on_film(),
            ":roll_id": non_empty(&sidecar.roll_id).filter(|_| !sidecar.roll_converted),
            ":shot_date": row.shot_date,
            ":date_source": row.date_source.as_str(),
            ":set_shot_date": non_empty(&sidecar.shot_date),
            ":set_camera": non_empty(&sidecar.camera),
            ":set_lens": non_empty(&sidecar.lens),
            ":rating": sidecar.rating,
            ":title": non_empty(&sidecar.title),
            ":tags": sidecar.tags.join("\n"),
            ":collections": sidecar.collections.join("\n"),
            ":caption": non_empty(&sidecar.caption),
            ":suggestions": serde_json::to_string(&pending)?,
            ":stamp": row.stamp,
            ":file_stamp": sidecar.linked_file.as_ref().map(|file| &file.stamp),
            ":original": original.as_str(),
        },
    )?;
    Ok(())
}

fn asset(row: &Row, cache: &Cache) -> rusqlite::Result<Asset> {
    let lines = |text: String| text.lines().map(String::from).collect();
    let hash: String = row.get("hash")?;
    let on_film: bool = row.get("on_film")?;
    let from_file = |column| if on_film { Ok(None) } else { row.get(column) };
    let path: String = row.get("path")?;
    let link = match linked::split(Path::new(&path)) {
        Some((source, file)) => Some(Link {
            source: source.into(),
            path: file.to_string_lossy().into_owned(),
            original: Original::parse(&row.get::<_, String>("original")?),
            size: row.get("original_size")?,
        }),
        None => None,
    };
    Ok(Asset {
        id: row.get("id")?,
        link,
        path,
        original_filename: row.get("original_filename")?,
        thumb: cache.thumb(&hash).map(|path| path.to_string_lossy().into_owned()),
        favorite: row.get("favorite")?,
        imported_at: row.get("imported_at")?,
        deleted_at: row.get("deleted_at")?,
        review: row.get("review")?,
        reviewed_at: row.get("reviewed_at")?,
        captured_at: from_file("captured_at")?,
        camera: from_file("camera")?,
        lens: from_file("lens")?,
        width: row.get("width")?,
        height: row.get("height")?,
        stock: row.get("stock")?,
        shot_date: row.get("shot_date")?,
        date_source: row.get("date_source")?,
        set_shot_date: row.get("set_shot_date")?,
        set_camera: row.get("set_camera")?,
        set_lens: row.get("set_lens")?,
        rating: row.get("rating")?,
        title: row.get("title")?,
        tags: lines(row.get("tags")?),
        collections: lines(row.get("collections")?),
        caption: row.get("caption")?,
        // Only Fixer writes this column; a row it can't read just shows no suggestions.
        suggestions: serde_json::from_str(&row.get::<_, String>("suggestions")?).unwrap_or_default(),
    })
}

/// Empty sidecar fields are stored as NULL, which the page reads as "not set".
fn non_empty(text: &str) -> Option<&str> {
    (!text.is_empty()).then_some(text)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::media::Info;
    use crate::vault::sidecar::Sidecar;

    fn row(path: &str, sidecar: Sidecar) -> IndexRow {
        IndexRow::new(path.into(), sidecar, Info::default(), path.into())
    }

    #[test]
    fn upserts_by_path_and_lists_in_shot_order() {
        let dir = tempfile::tempdir().unwrap();
        let index = Index::open(dir.path()).unwrap();
        let later = Sidecar { hash: "blake3:aa".into(), shot_date: "2026-09".into(), ..Default::default() };
        let earlier = Sidecar { hash: "blake3:bb".into(), shot_date: "2026-08".into(), ..Default::default() };
        index.upsert(&row("b.jpg", later)).unwrap();
        index.upsert(&row("a.jpg", earlier.clone())).unwrap();
        index.upsert(&row("a.jpg", Sidecar { rating: 4, title: "Lobby".into(), ..earlier })).unwrap();

        let cache = Cache::new(dir.path());
        let assets = index.list(&cache).unwrap();
        assert_eq!(assets.iter().map(|a| a.path.as_str()).collect::<Vec<_>>(), ["a.jpg", "b.jpg"]);
        assert_eq!((assets[0].rating, assets[0].title.as_deref()), (4, Some("Lobby")));
        assert_eq!(assets[0].camera, None);
        assert_eq!(index.path_of(assets[1].id).unwrap(), "b.jpg");
        assert!(
            index.find_hash("blake3:aa").unwrap().is_some()
                && index.find_hash("blake3:cc").unwrap().is_none()
        );

        assert_eq!(index.unembedded().unwrap().len(), 2);
        index.set_embedding("blake3:aa", &[0.5, -1.0]).unwrap();
        assert_eq!(index.embeddings().unwrap(), [(assets[1].id, vec![0.5, -1.0])]);
        assert_eq!(index.unembedded().unwrap(), [(assets[0].id, "a.jpg".into(), "blake3:bb".into())]);

        let ids = [assets[1].id, 999, assets[0].id];
        assert_eq!(index.without_look(&ids).unwrap().len(), 2);
        let look = Look { likeness: vec![0.6, 0.8], sharpness: 1.5 };
        index.set_look("blake3:bb", &look).unwrap();
        assert_eq!(index.looks(&ids).unwrap(), [(assets[0].id, look)]);
        assert_eq!(index.without_look(&ids).unwrap(), [("b.jpg".into(), "blake3:aa".into())]);

        index.remove(&["b.jpg".into()]).unwrap();
        index.forget_stamps().unwrap();
        drop(index);
        let stamps = Index::open(dir.path()).unwrap().stamps().unwrap();
        assert_eq!(stamps, HashMap::from([("a.jpg".into(), String::new())]), "an up-to-date index is kept");
    }
}
