//! Sources: folders and cards outside the vault that Fixer goes back to for new photos.
//! Each is a record in `.fixer/sources/<id>.json`. Syncing one only ever copies photos in.

use crate::dates;
use crate::error::{Error, Result};
use crate::vault::{FIXER_DIR, files};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Source {
    pub id: String,
    pub name: String,
    pub path: PathBuf,
    /// Only photos taken between these are synced: a date, optionally with a time, or empty.
    pub from: String,
    pub to: String,
    /// Sync whenever it's connected and has something new, not only when asked.
    pub automatic: bool,
    /// Open a review of the photos each sync brings in.
    pub review: bool,
    /// Photos the person chose not to import, which a sync leaves alone.
    pub left_out: Vec<LeftOut>,
}

/// Cameras use the same filenames again, so the time tells a new photo from this one. Without a
/// time it's whatever has the path: a file that couldn't be read then may be readable later.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq, Hash)]
#[serde(rename_all = "camelCase")]
pub struct LeftOut {
    /// Relative to the source.
    pub path: PathBuf,
    pub taken_at: Option<String>,
}

fn dir(vault: &Path) -> PathBuf {
    vault.join(FIXER_DIR).join("sources")
}

/// Saves `source`, giving a new one (empty id) an id. Returns what was saved.
pub fn save(vault: &Path, mut source: Source) -> Result<Source> {
    if source.id.is_empty() {
        source.id = files::new_id();
    }
    let record = record_path(vault, &source.id)?;
    source.name = source.name.trim().into();
    if source.name.is_empty() {
        return Err(Error::invalid("A source needs a name."));
    }
    if !source.path.is_absolute() {
        return Err(Error::invalid("A source needs a folder."));
    }
    let saved = load_all(vault)?;
    // Two Macs can each add the same folder. Both must stay editable.
    let moved = !saved.iter().any(|other| other.id == source.id && other.path == source.path);
    if moved && saved.iter().any(|other| other.path == source.path) {
        return Err(Error::invalid("That folder is already a source."));
    }
    dates::check_with_time(&source.from)?;
    dates::check_with_time(&source.to)?;
    if !source.to.is_empty() && !dates::in_range(Some(&source.from), "", &source.to) {
        return Err(Error::invalid("“From” needs to be before “To”."));
    }
    files::write_json(&record, &source)?;
    Ok(source)
}

/// Forget a source. The photos it brought in stay.
pub fn remove(vault: &Path, id: &str) -> Result<()> {
    Ok(fs::remove_file(record_path(vault, id)?)?)
}

/// By name.
pub fn load_all(vault: &Path) -> Result<Vec<Source>> {
    let mut sources: Vec<Source> = files::read_json_dir(&dir(vault))?;
    sources.sort_by_cached_key(|source| source.name.to_lowercase());
    Ok(sources)
}

pub fn load(vault: &Path, id: &str) -> Result<Source> {
    files::read_json(&record_path(vault, id)?)?.ok_or_else(|| Error::invalid("That source was removed."))
}

fn record_path(vault: &Path, id: &str) -> Result<PathBuf> {
    files::record_path(&dir(vault), id).ok_or_else(|| Error::invalid("Not a source id."))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn save_load_and_remove() {
        let dir = tempfile::tempdir().unwrap();
        let vault = dir.path();
        let new =
            |name: &str, path: &str| Source { name: name.into(), path: path.into(), ..Default::default() };
        let phone = save(vault, new(" iPhone exports ", "/Users/me/Phone")).unwrap();
        assert_eq!(phone.name, "iPhone exports");
        let card = save(vault, new("card", "/Volumes/EOS")).unwrap();
        assert_eq!(load_all(vault).unwrap(), [card.clone(), phone.clone()]);
        assert_eq!(load(vault, &card.id).unwrap(), card);

        assert!(save(vault, new("", "/a")).is_err());
        assert!(save(vault, new("a", "relative")).is_err());
        assert!(save(vault, new("again", "/Volumes/EOS")).is_err());
        let twin = Source { id: files::new_id(), ..card.clone() };
        files::write_json(&record_path(vault, &twin.id).unwrap(), &twin).unwrap();
        assert!(save(vault, Source { name: "Card".into(), ..card.clone() }).is_ok());
        assert!(save(vault, Source { path: "/Volumes/EOS".into(), ..phone.clone() }).is_err());
        assert!(save(vault, Source { from: "May".into(), ..phone.clone() }).is_err());
        let backwards = Source { from: "2026-12-26".into(), to: "2026-12-24".into(), ..phone.clone() };
        assert!(save(vault, backwards).is_err());
        let one_day = Source { from: "2026-12-26T09:00".into(), to: "2026-12-26".into(), ..phone.clone() };
        assert!(save(vault, one_day).is_ok());

        remove(vault, &card.id).unwrap();
        assert!(load(vault, &card.id).is_err());
        assert!(remove(vault, "../../evil").is_err());
    }
}
