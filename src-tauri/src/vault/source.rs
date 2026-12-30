//! Sources: folders and cards outside the vault that Fixer goes back to for new photos.
//! Each is a record in `.fixer/sources/<id>.json`. Syncing one copies photos in, or links them
//! (`vault::linked`), and never changes the folder.

use crate::dates;
use crate::error::{Error, Result};
use crate::vault::{FIXER_DIR, files};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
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
    /// Its photos are left where they are. Changed only by `set_linked`.
    pub linked: bool,
    /// Taken out of Fixer, keeping the sidecars of the photos it linked. Linking the
    /// same folder again brings them back.
    pub disconnected: bool,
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

impl LeftOut {
    /// Whether `photos` has the file at `path`, taken then.
    pub fn has(photos: &HashSet<&LeftOut>, path: &Path, taken_at: Option<&str>) -> bool {
        let has = |taken_at| photos.contains(&LeftOut { path: path.into(), taken_at });
        has(taken_at.map(Into::into)) || has(None)
    }
}

impl Source {
    fn can_relink(&self, path: &Path) -> bool {
        self.disconnected && self.path == path
    }
}

fn dir(vault: &Path) -> PathBuf {
    vault.join(FIXER_DIR).join("sources")
}

/// Saves `source`, giving a new one (empty id) an id. Returns what was saved.
pub fn save(vault: &Path, mut source: Source) -> Result<Source> {
    let all: Vec<Source> = files::read_json_dir(&dir(vault))?;
    if source.id.is_empty() {
        source.id = match all.iter().find(|before| source.linked && before.can_relink(&source.path)) {
            Some(before) => before.id.clone(),
            None => files::new_id(),
        };
    } else if let Some(before) = all.iter().find(|before| before.id == source.id) {
        source.linked = before.linked;
    }
    let record = record_path(vault, &source.id)?;
    source.name = source.name.trim().into();
    if source.name.is_empty() {
        return Err(Error::invalid("A source needs a name."));
    }
    if !source.path.is_absolute() {
        return Err(Error::invalid("A source needs a folder."));
    }
    let saved: Vec<_> = all.iter().filter(|other| !other.disconnected).collect();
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

pub fn set_linked(vault: &Path, id: &str, linked: bool) -> Result<Source> {
    let source = Source { linked, ..load(vault, id)? };
    files::write_json(&record_path(vault, id)?, &source)?;
    Ok(source)
}

/// Forget a source. The photos it brought in stay.
pub fn remove(vault: &Path, id: &str) -> Result<()> {
    Ok(fs::remove_file(record_path(vault, id)?)?)
}

/// By name, without the disconnected ones.
pub fn load_all(vault: &Path) -> Result<Vec<Source>> {
    by_name(vault, |source| !source.disconnected)
}

pub fn disconnected(vault: &Path) -> Result<Vec<Source>> {
    by_name(vault, |source| source.disconnected)
}

fn by_name(vault: &Path, wanted: impl Fn(&Source) -> bool) -> Result<Vec<Source>> {
    let mut sources: Vec<Source> = files::read_json_dir(&dir(vault))?;
    sources.retain(wanted);
    sources.sort_by_cached_key(|source| source.name.to_lowercase());
    Ok(sources)
}

/// Whether linking the folder at `path` would bring back photos linked before.
pub fn was_linked(vault: &Path, path: &Path) -> Result<bool> {
    let all: Vec<Source> = files::read_json_dir(&dir(vault))?;
    Ok(all.iter().any(|source| source.can_relink(path)))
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

    #[test]
    fn linking_a_disconnected_folder_again_takes_over_its_record() {
        let dir = tempfile::tempdir().unwrap();
        let vault = dir.path();
        let new = |linked| Source {
            name: "Archive".into(),
            path: "/Volumes/Archive".into(),
            linked,
            ..Default::default()
        };
        let first = save(vault, new(true)).unwrap();
        assert!(save(vault, Source { linked: false, ..first.clone() }).unwrap().linked);
        assert!(!was_linked(vault, &first.path).unwrap());

        save(vault, Source { disconnected: true, ..first.clone() }).unwrap();
        assert!(load_all(vault).unwrap().is_empty());
        assert!(was_linked(vault, &first.path).unwrap());
        let copied = save(vault, new(false)).unwrap();
        assert_ne!(copied.id, first.id);
        remove(vault, &copied.id).unwrap();

        let again = save(vault, new(true)).unwrap();
        assert_eq!(again.id, first.id);
        assert_eq!(load_all(vault).unwrap(), [again]);
    }
}
