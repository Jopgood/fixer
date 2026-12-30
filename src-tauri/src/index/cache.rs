//! Images Fixer makes from a photo, named by its content hash so they follow the photo
//! anywhere in the vault: grid thumbnails, loupe previews, full-size copies for zooming in
//! and the small copies sent to Claude. They live beside the index, never in the vault.

use crate::content_hash;
use crate::error::Result;
use crate::media;
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

const THUMB_SIZE: i64 = 512;
const PREVIEW_SIZE: i64 = 2560;
const AI_COPY_SIZE: i64 = 1024;
const FOLDER_THUMBS: &str = "folder-thumbs";

pub struct Cache {
    dir: PathBuf,
}

impl Cache {
    pub fn new(dir: &Path) -> Cache {
        Cache { dir: dir.to_path_buf() }
    }

    /// `thumbs/9f/9f2c….jpg`: split by the first two characters to keep folders small.
    pub fn thumb_path(&self, hash: &str) -> PathBuf {
        self.sharded("thumbs", hash)
    }

    pub fn thumb(&self, hash: &str) -> Option<PathBuf> {
        Some(self.thumb_path(hash)).filter(|path| path.exists())
    }

    /// Make the thumbnail if it isn't there yet. A failure only means a blank tile.
    pub fn ensure_thumb(&self, photo: &Path, hash: &str) {
        let path = self.thumb_path(hash);
        if let Err(e) = make_once(&path, || media::thumbnail(photo, &path, THUMB_SIZE)) {
            eprintln!("thumbnail for {}: {e}", photo.display());
        }
    }

    /// A screen-sized JPEG for the loupe, made on first view.
    pub fn preview(&self, photo: &Path, hash: &str) -> Result<PathBuf> {
        let path = self.sharded("previews", hash);
        make_once(&path, || media::thumbnail(photo, &path, PREVIEW_SIZE))?;
        Ok(path)
    }

    pub fn find_preview(&self, hash: &str) -> Option<PathBuf> {
        Some(self.sharded("previews", hash)).filter(|path| path.exists())
    }

    /// The whole photo as a JPEG, for zooming in past the preview; made on first request.
    pub fn full(&self, photo: &Path, hash: &str) -> Result<PathBuf> {
        let path = self.sharded("full", hash);
        make_once(&path, || media::full_size(photo, &path))?;
        Ok(path)
    }

    pub fn find_full(&self, hash: &str) -> Option<PathBuf> {
        Some(self.sharded("full", hash)).filter(|path| path.exists())
    }

    /// A small copy with no metadata, as sent to Claude: ImageIO writes only the pixels.
    pub fn ai_copy(&self, photo: &Path, hash: &str) -> Result<PathBuf> {
        let path = self.ai_path(hash);
        make_once(&path, || media::thumbnail(photo, &path, AI_COPY_SIZE))?;
        Ok(path)
    }

    fn ai_path(&self, hash: &str) -> PathBuf {
        self.dir.join("ai").join(format!("{}.jpg", content_hash::hex(hash)))
    }

    /// Bytes of everything but thumbnails, and how many of those are of photos in `keep`.
    pub fn pictures(&self, keep: &HashSet<String>) -> (u64, u64) {
        let keep = hexes(keep);
        let (mut all, mut kept) = (0, 0);
        for file in self.picture_files() {
            let size = fs::metadata(&file).map_or(0, |meta| meta.len());
            all += size;
            kept += if is_of(&file, &keep) { size } else { 0 };
        }
        (all, kept)
    }

    /// Delete them, but for the ones of photos in `keep`. Thumbnails stay: the grid needs them all,
    /// and they're small.
    pub fn clear_pictures(&self, keep: &HashSet<String>) -> Result<()> {
        let keep = hexes(keep);
        for file in self.picture_files().into_iter().filter(|file| !is_of(file, &keep)) {
            fs::remove_file(file)?;
        }
        Ok(())
    }

    /// Delete everything made from a photo that has gone.
    pub fn remove(&self, hash: &str) {
        let made = ["previews", "full"].map(|kind| self.sharded(kind, hash));
        for path in made.into_iter().chain([self.thumb_path(hash), self.ai_path(hash)]) {
            let _ = fs::remove_file(path);
        }
    }

    fn picture_files(&self) -> Vec<PathBuf> {
        let mut files = Vec::new();
        let mut dirs = ["previews", "full", "ai"].map(|kind| self.dir.join(kind)).to_vec();
        while let Some(dir) = dirs.pop() {
            for entry in fs::read_dir(dir).into_iter().flatten().flatten() {
                let is_dir = entry.file_type().is_ok_and(|kind| kind.is_dir());
                if is_dir { dirs.push(entry.path()) } else { files.push(entry.path()) }
            }
        }
        files
    }

    /// A thumbnail of a photo outside the vault, for choosing what to import.
    pub fn folder_thumb(&self, photo: &Path, stamp: &str) -> Result<PathBuf> {
        let key = blake3::hash(format!("{}\n{stamp}", photo.display()).as_bytes()).to_hex();
        let path = self.dir.join(FOLDER_THUMBS).join(format!("{key}.jpg"));
        make_once(&path, || media::thumbnail(photo, &path, THUMB_SIZE))?;
        Ok(path)
    }

    /// Cards come and go, so these are only kept until the vault is next opened.
    pub fn clear_folder_thumbs(&self) {
        let _ = fs::remove_dir_all(self.dir.join(FOLDER_THUMBS));
    }

    fn sharded(&self, kind: &str, hash: &str) -> PathBuf {
        let hex = content_hash::hex(hash);
        self.dir.join(kind).join(hex.get(..2).unwrap_or("00")).join(format!("{hex}.jpg"))
    }
}

fn hexes(hashes: &HashSet<String>) -> HashSet<&str> {
    hashes.iter().map(|hash| content_hash::hex(hash)).collect()
}

fn is_of(file: &Path, hexes: &HashSet<&str>) -> bool {
    file.file_stem().and_then(|stem| stem.to_str()).is_some_and(|stem| hexes.contains(stem))
}

fn make_once(out: &Path, make: impl FnOnce() -> Result<()>) -> Result<()> {
    if out.exists() {
        return Ok(());
    }
    if let Some(dir) = out.parent() {
        fs::create_dir_all(dir)?;
    }
    make()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn named_by_hash() {
        let cache = Cache::new(Path::new("/index"));
        assert_eq!(cache.thumb_path("blake3:9f2c"), Path::new("/index/thumbs/9f/9f2c.jpg"));
        assert_eq!(cache.thumb("blake3:9f2c"), None);
    }
}
