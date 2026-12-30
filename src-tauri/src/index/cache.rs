//! Images Fixer makes from a photo, named by its content hash so they follow the photo
//! anywhere in the vault: grid thumbnails, loupe previews, full-size copies for zooming in
//! and the small copies sent to Claude. They live beside the index, never in the vault.

use crate::content_hash;
use crate::error::Result;
use crate::media;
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
    /// Never pruned; add an LRU sweep if the previews folder gets big.
    pub fn preview(&self, photo: &Path, hash: &str) -> Result<PathBuf> {
        let path = self.sharded("previews", hash);
        make_once(&path, || media::thumbnail(photo, &path, PREVIEW_SIZE))?;
        Ok(path)
    }

    pub fn find_preview(&self, hash: &str) -> Option<PathBuf> {
        Some(self.sharded("previews", hash)).filter(|path| path.exists())
    }

    /// The whole photo as a JPEG, for zooming in past the preview; made on first request.
    /// Never pruned, and big; sweep it along with the previews.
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
        let path = self.dir.join("ai").join(format!("{}.jpg", content_hash::hex(hash)));
        make_once(&path, || media::thumbnail(photo, &path, AI_COPY_SIZE))?;
        Ok(path)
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
