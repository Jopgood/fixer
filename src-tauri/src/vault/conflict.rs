//! Conflict copies: the second file a sync service keeps when two Macs change the same
//! one before syncing. Found by what's inside, never by name, so any service's naming
//! is covered. Nothing is deleted: a settled copy moves to `.fixer/conflicts/`.

use crate::error::Result;
use crate::vault::{FIXER_DIR, files, modified};
use serde::Deserialize;
use std::fs;
use std::path::Path;

#[derive(Deserialize)]
struct Record {
    id: String,
}

/// Settle conflict copies of roll and collection records: the one changed last becomes
/// `<id>.json`. Returns how many were settled.
pub fn settle_records(vault: &Path) -> Result<usize> {
    let mut settled = 0;
    for kind in ["rolls", "collections"] {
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
    let relative = file.strip_prefix(vault).unwrap_or(file.file_name().map(Path::new).unwrap_or(file));
    let mut dest = vault.join(FIXER_DIR).join("conflicts").join(relative);
    if dest.exists() {
        let name = dest.file_name().unwrap_or_default().to_string_lossy().into_owned();
        dest.set_file_name(format!("{} {name}", chrono::Utc::now().format("%Y%m%d-%H%M%S%.3f")));
    }
    fs::create_dir_all(dest.parent().unwrap_or(vault))?;
    fs::rename(file, &dest)?;
    Ok(())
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
}
