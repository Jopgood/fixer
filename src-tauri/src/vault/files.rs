//! Writing files safely. The vault may be synced by iCloud Drive, so nothing is ever
//! written in place: each file is written beside its target and swapped in.

use crate::error::{Error, Result};
use serde::Serialize;
use serde::de::DeserializeOwned;
use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

/// Write beside the target then rename over it, so a crash never leaves half a file.
pub fn write_atomic(path: &Path, bytes: &[u8]) -> Result<()> {
    write_atomic_as_of(path, bytes, None)
}

/// `changed` is the modified time to give the file, if not now.
pub fn write_atomic_as_of(path: &Path, bytes: &[u8], changed: Option<SystemTime>) -> Result<()> {
    let name = path.file_name().ok_or_else(|| Error::invalid("Not a file path."))?;
    let tmp = path.with_file_name(format!(".{}.fixer-tmp", name.to_string_lossy()));
    fs::write(&tmp, bytes)?;
    if let Some(changed) = changed {
        fs::File::options().write(true).open(&tmp)?.set_modified(changed)?;
    }
    fs::rename(&tmp, path)?;
    Ok(())
}

/// Pretty JSON, so the files stay readable and diff well when synced.
pub fn write_json<T: Serialize>(path: &Path, value: &T) -> Result<()> {
    write_json_as_of(path, value, None)
}

pub fn write_json_as_of<T: Serialize>(path: &Path, value: &T, changed: Option<SystemTime>) -> Result<()> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir)?;
    }
    write_atomic_as_of(path, &serde_json::to_vec_pretty(value)?, changed)
}

/// `None` when the file doesn't exist.
pub fn read_json<T: DeserializeOwned>(path: &Path) -> Result<Option<T>> {
    match fs::read(path) {
        Ok(bytes) => Ok(Some(serde_json::from_slice(&bytes)?)),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.into()),
    }
}

/// Every `*.json` record in `dir`. One broken file is logged and skipped rather than
/// hiding all the others.
pub fn read_json_dir<T: DeserializeOwned>(dir: &Path) -> Result<Vec<T>> {
    let entries = match fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(e.into()),
    };
    let mut records = Vec::new();
    for entry in entries {
        let path = entry?.path();
        if !is_record(&path) {
            continue;
        }
        match read_json(&path) {
            Ok(Some(record)) => records.push(record),
            Ok(None) => {}
            Err(e) => eprintln!("{}: {e}", path.display()),
        }
    }
    Ok(records)
}

/// `<id>.json`. Any other name in a records folder is a sync service's conflict copy.
pub fn is_record(path: &Path) -> bool {
    path.extension().is_some_and(|ext| ext == "json")
        && path
            .file_stem()
            .and_then(|stem| stem.to_str())
            .is_some_and(|stem| uuid::Uuid::parse_str(stem).is_ok())
}

pub fn new_id() -> String {
    uuid::Uuid::new_v4().to_string()
}

/// `dir/<id>.json`. The id becomes a file name, so only ids Fixer made are allowed.
pub fn record_path(dir: &Path, id: &str) -> Option<PathBuf> {
    uuid::Uuid::parse_str(id).ok().map(|_| dir.join(format!("{id}.json")))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_atomically_and_reads_back() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("nested/kit.json");
        assert_eq!(read_json::<Vec<u32>>(&path).unwrap(), None);
        write_json(&path, &vec![1, 2]).unwrap();
        assert_eq!(read_json::<Vec<u32>>(&path).unwrap(), Some(vec![1, 2]));
        assert!(!dir.path().join("nested/.kit.json.fixer-tmp").exists());
    }

    #[test]
    fn a_broken_record_is_skipped() {
        let dir = tempfile::tempdir().unwrap();
        let name = |ext: &str| dir.path().join(format!("{}.{ext}", new_id()));
        write_json(&name("json"), &1).unwrap();
        fs::write(name("json"), "{ not json").unwrap();
        fs::write(name("txt"), "2").unwrap();
        write_json(&dir.path().join("copy 2.json"), &3).unwrap();
        assert_eq!(read_json_dir::<u32>(dir.path()).unwrap(), vec![1]);
        assert!(read_json_dir::<u32>(&dir.path().join("missing")).unwrap().is_empty());
    }

    #[test]
    fn record_ids_must_be_ours() {
        let id = new_id();
        assert_eq!(record_path(Path::new("rolls"), &id), Some(PathBuf::from(format!("rolls/{id}.json"))));
        assert_eq!(record_path(Path::new("rolls"), "../../evil"), None);
    }
}
