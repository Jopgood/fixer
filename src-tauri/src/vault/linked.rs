//! Photos a source leaves where they are. Each has its sidecar in the vault, at
//! `.fixer/linked/<source id>/<path in the source's folder>.xmp`, and is known everywhere by
//! that path without the `.xmp`. No file is ever there: `library` finds the original.

use crate::error::{Error, Result};
use crate::vault::{FIXER_DIR, stamp_of, walk};
use serde::Serialize;
use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

/// Whether the original can be read, when that was last looked at. One whose source isn't
/// connected keeps what it had.
#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Original {
    Here,
    /// Its cloud service keeps it elsewhere until something reads it.
    OnlineOnly,
    /// Gone from a folder that's connected.
    Missing,
}

impl Original {
    pub fn as_str(self) -> &'static str {
        match self {
            Original::Here => "here",
            Original::OnlineOnly => "onlineOnly",
            Original::Missing => "missing",
        }
    }

    pub fn of(file: &Path) -> Original {
        match file.exists() {
            false => Original::Missing,
            true if is_online_only(file) => Original::OnlineOnly,
            true => Original::Here,
        }
    }

    pub fn parse(text: &str) -> Original {
        match text {
            "onlineOnly" => Original::OnlineOnly,
            "missing" => Original::Missing,
            _ => Original::Here,
        }
    }
}

const UNREAD: &str = "unread:";

/// Stands in for the content hash of a photo that has never been read.
pub fn unread_hash(source_id: &str, path: &Path) -> String {
    let key = blake3::hash(format!("{source_id}\n{}", path.display()).as_bytes()).to_hex();
    format!("{UNREAD}{key}")
}

pub fn is_unread(hash: &str) -> bool {
    hash.starts_with(UNREAD)
}

/// The start of the path of each of a source's photos, relative to the vault. Of every linked
/// photo's if the id is empty.
pub fn prefix(source_id: &str) -> String {
    let all = format!("{FIXER_DIR}/linked/");
    if source_id.is_empty() { all } else { format!("{all}{source_id}/") }
}

pub fn dir(vault: &Path, source_id: &str) -> PathBuf {
    vault.join(prefix(source_id))
}

/// The source a photo was linked by and its path in that source's folder, from its path in
/// the vault. `None` for a photo that's in the vault itself.
pub fn split(relative: &Path) -> Option<(&str, &Path)> {
    let rest = relative.strip_prefix(FIXER_DIR).ok()?.strip_prefix("linked").ok()?;
    let id = rest.iter().next()?.to_str()?;
    let path = rest.strip_prefix(id).ok()?;
    (!path.as_os_str().is_empty()).then_some((id, path))
}

/// Every sidecar kept for a source, with any conflict copies of them.
pub fn sidecars(vault: &Path, source_id: &str) -> Result<Vec<PathBuf>> {
    let dir = dir(vault, source_id);
    if !dir.exists() {
        return Ok(Vec::new());
    }
    let mut files = walk(&dir)?;
    files.retain(|file| file.extension().is_some_and(|ext| ext == "xmp"));
    Ok(files)
}

/// Size and modified time to the second, which survive a file being copied to another disk or
/// synced by a cloud service better than nanoseconds do.
pub fn file_stamp(file: &Path) -> String {
    stamp_of(file, |time| time.duration_since(UNIX_EPOCH).map_or(0, |time| time.as_secs().into()))
}

/// Whether reading the file would download it first.
#[cfg(target_os = "macos")]
pub fn is_online_only(file: &Path) -> bool {
    use std::os::macos::fs::MetadataExt;
    /// `SF_DATALESS`. Only macOS can set it, so tests use `UF_NODUMP` in its place.
    const DATALESS: u32 = if cfg!(test) { 0x1 } else { 0x4000_0000 };
    fs::metadata(file).is_ok_and(|meta| meta.st_flags() & DATALESS != 0)
}

#[cfg(not(target_os = "macos"))]
pub fn is_online_only(_file: &Path) -> bool {
    false
}

/// Move a photo's sidecar to where it belongs once its original has moved.
pub fn move_sidecar(from: &Path, to: &Path) -> Result<()> {
    if let Some(dir) = to.parent() {
        fs::create_dir_all(dir)?;
    }
    match fs::metadata(to) {
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(fs::rename(from, to)?),
        Err(e) => Err(e.into()),
        Ok(_) => Err(Error::invalid(format!("{} already exists", to.display()))),
    }
}

/// Whether a folder is on a camera's card: another disk with the `DCIM` folder cameras make.
pub fn is_on_memory_card(folder: &Path) -> bool {
    volume(folder).is_some_and(|volume| volume.join("DCIM").is_dir())
}

/// Whether `path` is on a disk that isn't connected.
pub fn is_unplugged(path: &Path) -> bool {
    volume(path).is_some_and(|volume| !volume.is_dir())
}

fn volume(path: &Path) -> Option<PathBuf> {
    let name = path.strip_prefix("/Volumes").ok()?.components().next()?;
    Some(Path::new("/Volumes").join(name))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn splits_a_path_into_its_source_and_the_rest() {
        let path = PathBuf::from(prefix("abc")).join("Trip/a.jpg");
        assert_eq!(split(&path), Some(("abc", Path::new("Trip/a.jpg"))));
        assert_eq!(split(Path::new(".fixer/linked/abc")), None);
        assert_eq!(split(Path::new(".fixer/sources/abc.json")), None);
        assert_eq!(split(Path::new("2026/a.jpg")), None);
    }

    #[test]
    fn an_unread_photo_has_a_hash_of_its_own() {
        let hash = unread_hash("abc", Path::new("a.jpg"));
        assert!(is_unread(&hash));
        assert_eq!(hash, unread_hash("abc", Path::new("a.jpg")));
        assert_ne!(hash, unread_hash("abc", Path::new("b.jpg")));
        assert_ne!(hash, unread_hash("abd", Path::new("a.jpg")));
        assert!(!is_unread("blake3:9f2c"));
    }

    #[test]
    fn never_moves_a_sidecar_over_another() {
        let tmp = tempfile::tempdir().unwrap();
        let (a, b) = (tmp.path().join("a.xmp"), tmp.path().join("deep/b.xmp"));
        fs::write(&a, "a").unwrap();
        move_sidecar(&a, &b).unwrap();
        fs::write(&a, "again").unwrap();
        assert!(move_sidecar(&a, &b).is_err());
        assert_eq!(fs::read_to_string(&b).unwrap(), "a");
    }

    #[test]
    fn only_other_disks_can_be_cards() {
        let volume = |path| volume(Path::new(path));
        assert_eq!(volume("/Volumes/EOS/DCIM/100"), Some("/Volumes/EOS".into()));
        assert_eq!(volume("/Users/me/Pictures/DCIM"), None);
        assert_eq!(volume("/Volumes"), None);
    }
}
