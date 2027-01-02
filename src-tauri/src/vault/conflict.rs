//! Conflict copies: the second file a sync service keeps when two Macs change the same
//! one before syncing. Found by what's inside, never by name, so any service's naming
//! is covered. iCloud Drive keeps no second file, only hidden versions of the first
//! (see `versions`). Nothing is deleted: a settled copy goes to `.fixer/conflicts/`.

use crate::error::Result;
use crate::vault::versions::Version;
use crate::vault::{FIXER_DIR, files, modified};
use serde::Deserialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

/// Folders in `.fixer/` with one `<id>.json` for each record people edit.
pub const RECORD_DIRS: [&str; 5] = ["rolls", "collections", "views", "sources", "reviews"];

#[derive(Deserialize)]
struct Record {
    id: String,
}

/// Settle conflict copies of the records in `RECORD_DIRS`: the one changed last becomes
/// `<id>.json`. Returns how many were settled.
pub fn settle_records(vault: &Path) -> Result<usize> {
    let mut settled = 0;
    for kind in RECORD_DIRS {
        let dir = vault.join(FIXER_DIR).join(kind);
        let Ok(entries) = fs::read_dir(&dir) else { continue };
        for entry in entries {
            let copy = entry?.path();
            if copy.extension().is_none_or(|ext| ext != "json") || files::is_record(&copy) {
                continue;
            }
            let Some(own) = files::read_json::<Record>(&copy)
                .ok()
                .flatten()
                .and_then(|record| files::record_path(&dir, &record.id))
            else {
                continue;
            };
            if modified(&copy) > modified(&own) {
                if own.exists() {
                    set_aside(vault, &own)?;
                }
                fs::rename(&copy, &own)?;
            } else {
                set_aside(vault, &copy)?;
            }
            settled += 1;
        }
    }
    Ok(settled)
}

/// Move a settled file to the same place under `.fixer/conflicts/`.
pub fn set_aside(vault: &Path, file: &Path) -> Result<()> {
    let mut dest = set_aside_path(vault, file);
    if dest.exists() {
        let name = dest.file_name().unwrap_or_default().to_string_lossy().into_owned();
        dest.set_file_name(format!("{} {name}", chrono::Utc::now().format("%Y%m%d-%H%M%S%.3f")));
    }
    fs::create_dir_all(dest.parent().unwrap_or(vault))?;
    fs::rename(file, &dest)?;
    Ok(())
}

fn set_aside_path(vault: &Path, file: &Path) -> PathBuf {
    let relative = file.strip_prefix(vault).unwrap_or(file.file_name().map(Path::new).unwrap_or(file));
    vault.join(FIXER_DIR).join("conflicts").join(relative)
}

/// Copy a version of `file` to `.fixer/conflicts/`. Named by when it was changed, so
/// settling the same version again, here or on another Mac, makes no second copy. A merged
/// file has the time of an edit in it, so different versions can share a time.
pub fn keep_version(vault: &Path, file: &Path, version: &Path, changed: SystemTime) -> Result<()> {
    let bytes = fs::read(version)?;
    let mut dest = set_aside_path(vault, file);
    let name = dest.file_name().unwrap_or_default().to_string_lossy().into_owned();
    let changed = chrono::DateTime::<chrono::Utc>::from(changed);
    let changed = changed.format("%Y%m%d-%H%M%S%.3f");
    dest.set_file_name(format!("{changed} {name}"));
    let mut copy = 1;
    while dest.exists() {
        if fs::read(&dest)? == bytes {
            return Ok(());
        }
        copy += 1;
        dest.set_file_name(format!("{changed}-{copy} {name}"));
    }
    fs::create_dir_all(dest.parent().unwrap_or(vault))?;
    files::write_atomic(&dest, &bytes)
}

/// A file in `.fixer/` that people's edits change: one in `RECORD_DIRS`, the kit lists, the
/// sidebar order or when Recently Deleted clears.
pub fn is_editable_record(vault: &Path, path: &Path) -> bool {
    let Ok(relative) = path.strip_prefix(vault.join(FIXER_DIR)) else { return false };
    match relative.parent().and_then(Path::to_str) {
        Some("") => matches!(relative.to_str(), Some("kit.json" | "sidebar.json" | "recently-deleted.json")),
        Some(dir) if RECORD_DIRS.contains(&dir) => files::is_record(path),
        _ => false,
    }
}

/// Settle one record's versions: the one changed last becomes the file, and the rest are
/// kept. Returns the versions dealt with; an unreadable one is left for the next try.
pub fn settle_record_versions<'a>(
    vault: &Path,
    record: &Path,
    versions: &'a [Version],
) -> Result<Vec<&'a Version>> {
    let readable: Vec<_> = versions
        .iter()
        .filter(|version| matches!(files::read_json::<serde_json::Value>(&version.path), Ok(Some(_))))
        .collect();
    let Some(newest) = readable.iter().max_by_key(|version| version.modified) else { return Ok(readable) };
    let ours = modified(record);
    for version in &readable {
        keep_version(vault, record, &version.path, version.modified)?;
    }
    let bytes = fs::read(&newest.path)?;
    // Both Macs may have settled the same versions. Writing equal files again would only make
    // iCloud see another conflict.
    let same = ours.is_some() && fs::read(record)? == bytes;
    if !same && ours.is_none_or(|ours| newest.modified > ours) {
        if let Some(ours) = ours {
            keep_version(vault, record, record, ours)?;
        }
        files::write_atomic_as_of(record, &bytes, Some(newest.modified))?;
    }
    Ok(readable)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vault::collection::{self, Collection};

    #[test]
    fn the_record_changed_last_wins() {
        let tmp = tempfile::tempdir().unwrap();
        let vault = tmp.path();
        let saved =
            collection::save(vault, Collection { name: "Tour".into(), ..Default::default() }).unwrap();
        let dir = vault.join(".fixer/collections");
        std::thread::sleep(std::time::Duration::from_millis(20));
        files::write_json(
            &dir.join(format!("{} 2.json", saved.id)),
            &Collection { name: "Tour 2026".into(), ..saved.clone() },
        )
        .unwrap();
        assert_eq!(collection::load_all(vault).unwrap().len(), 1, "a copy is never loaded");

        assert_eq!(settle_records(vault).unwrap(), 1);
        assert_eq!(collection::load_all(vault).unwrap()[0].name, "Tour 2026");
        let kept: Collection = files::read_json(
            &vault.join(".fixer/conflicts/.fixer/collections").join(format!("{}.json", saved.id)),
        )
        .unwrap()
        .unwrap();
        assert_eq!(kept.name, "Tour");
        assert_eq!(settle_records(vault).unwrap(), 0);
    }

    #[test]
    fn copies_of_every_kind_of_record_are_settled() {
        let tmp = tempfile::tempdir().unwrap();
        let vault = tmp.path();
        let id = files::new_id();
        for kind in RECORD_DIRS {
            let copy = vault.join(FIXER_DIR).join(kind).join(format!("{id} 2.json"));
            files::write_json(&copy, &serde_json::json!({ "id": id })).unwrap();
        }

        assert_eq!(settle_records(vault).unwrap(), RECORD_DIRS.len());
        for kind in RECORD_DIRS {
            assert!(vault.join(FIXER_DIR).join(kind).join(format!("{id}.json")).exists(), "{kind}");
        }
    }

    #[test]
    fn the_record_version_changed_last_wins() {
        let tmp = tempfile::tempdir().unwrap();
        let vault = tmp.path();
        let record = vault.join(".fixer/kit.json");
        files::write_json(&record, &"ours").unwrap();
        let ours = modified(&record).unwrap();
        let version = |name: &str, contents: &str, modified| {
            let path = vault.join(name);
            fs::write(&path, contents).unwrap();
            Version::new(path, modified)
        };
        let hour = std::time::Duration::from_secs(3600);
        let versions = [
            version("older", "\"older\"", ours - hour),
            version("newer", "\"newer\"", ours + hour),
            version("broken", "{ not json", ours + hour * 2),
        ];

        for _ in 0..2 {
            assert_eq!(settle_record_versions(vault, &record, &versions).unwrap().len(), 2);
            assert_eq!(files::read_json::<String>(&record).unwrap().unwrap(), "newer");
            assert_eq!(modified(&record), Some(ours + hour), "settling isn't an edit");
            assert_eq!(fs::read_dir(vault.join(".fixer/conflicts/.fixer")).unwrap().count(), 3);
        }
    }

    #[test]
    fn different_versions_changed_at_the_same_time_are_all_kept() {
        let tmp = tempfile::tempdir().unwrap();
        let vault = tmp.path();
        for contents in ["one", "two", "one", "two"] {
            fs::write(vault.join("version"), contents).unwrap();
            keep_version(vault, &vault.join("a.xmp"), &vault.join("version"), SystemTime::UNIX_EPOCH)
                .unwrap();
        }
        assert_eq!(fs::read_dir(vault.join(".fixer/conflicts")).unwrap().count(), 2);
    }

    #[test]
    fn an_equal_record_version_is_not_written_again() {
        let tmp = tempfile::tempdir().unwrap();
        let vault = tmp.path();
        let record = vault.join(".fixer/kit.json");
        files::write_json(&record, &"same").unwrap();
        let ours = modified(&record).unwrap() - std::time::Duration::from_secs(60);
        fs::File::open(&record).unwrap().set_modified(ours).unwrap();
        let theirs = vault.join("theirs");
        fs::copy(&record, &theirs).unwrap();
        let versions = [Version::new(theirs, ours + std::time::Duration::from_secs(5))];

        assert_eq!(settle_record_versions(vault, &record, &versions).unwrap().len(), 1);
        assert_eq!(modified(&record), Some(ours));
    }

    #[test]
    fn only_records_people_edit_are_settled() {
        let vault = Path::new("/vault");
        let id = files::new_id();
        for path in [
            format!("rolls/{id}.json"),
            format!("collections/{id}.json"),
            format!("views/{id}.json"),
            "kit.json".into(),
        ] {
            assert!(is_editable_record(vault, &vault.join(".fixer").join(&path)), "{path}");
        }
        for path in ["vault.json", "rolls/copy 2.json", "conflicts/.fixer/kit.json"] {
            assert!(!is_editable_record(vault, &vault.join(".fixer").join(path)), "{path}");
        }
    }
}
