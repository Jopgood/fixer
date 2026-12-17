//! A photo is known by the BLAKE3 hash of its bytes, written `blake3:<hex>`. It finds
//! duplicates on import and names the cached thumbnails, so they survive a move.

use crate::error::Result;
use std::fs::File;
use std::path::Path;

const PREFIX: &str = "blake3:";

pub fn of_file(path: &Path) -> Result<String> {
    let mut hasher = blake3::Hasher::new();
    hasher.update_reader(File::open(path)?)?;
    Ok(format!("{PREFIX}{}", hasher.finalize().to_hex()))
}

/// The hash without its `blake3:` prefix, for file names.
pub fn hex(hash: &str) -> &str {
    hash.trim_start_matches(PREFIX)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hashes_bytes_not_names() {
        let dir = tempfile::tempdir().unwrap();
        let (a, b) = (dir.path().join("a.jpg"), dir.path().join("b.jpg"));
        std::fs::write(&a, b"same").unwrap();
        std::fs::write(&b, b"same").unwrap();
        let hash = of_file(&a).unwrap();
        assert_eq!(hash, of_file(&b).unwrap());
        assert!(hash.starts_with("blake3:"));
        assert_eq!(hex(&hash).len(), 64);
    }
}
