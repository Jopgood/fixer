//! What Fixer keeps besides photos, on this Mac and in the vault, and clearing it.

use super::Library;
use crate::error::Result;
use crate::vault::history;
use crate::vault::linked::{self, Original};
use crate::vault::source;
use crate::vault::{Vault, files};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Serialize, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct Storage {
    /// Bytes of pictures made from photos, without the grid's thumbnails.
    pub pictures: u64,
    /// The part of `pictures` that `clear_pictures` keeps.
    pub kept: u64,
    /// Bytes left on this Mac by vaults that have gone.
    pub old_vaults: u64,
    /// Folders taken out of Fixer whose photos' tags and ratings were kept.
    pub disconnected: Vec<Disconnected>,
    /// Photos deleted for good, which syncs and imports skip.
    pub deletions: usize,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Disconnected {
    pub id: String,
    pub name: String,
    pub path: PathBuf,
    pub photos: usize,
    pub size: u64,
}

/// `vault.json` in each vault's folder on this Mac.
#[derive(Serialize, Deserialize, PartialEq)]
struct VaultPath {
    path: PathBuf,
}

fn vault_path_file(dir: &Path) -> PathBuf {
    dir.join("vault.json")
}

/// Note which vault `dir` is for, so it can be told when that vault has gone.
pub(super) fn note_vault(dir: &Path, vault: &Vault) -> Result<()> {
    let file = vault_path_file(dir);
    let now = VaultPath { path: vault.path.clone() };
    if files::read_json(&file).ok().flatten().as_ref() == Some(&now) {
        return Ok(());
    }
    files::write_json(&file, &now)
}

impl Library {
    pub fn storage(&self) -> Result<Storage> {
        let (pictures, kept) = self.cache.pictures(&self.not_remakeable()?);
        let mut disconnected = Vec::new();
        for source in source::disconnected(&self.vault.path)? {
            let sidecars = linked::sidecars(&self.vault.path, &source.id)?;
            disconnected.push(Disconnected {
                photos: sidecars.len(),
                size: sidecars.iter().filter_map(|file| fs::metadata(file).ok()).map(|meta| meta.len()).sum(),
                id: source.id,
                name: source.name,
                path: source.path,
            });
        }
        Ok(Storage {
            pictures,
            kept,
            old_vaults: self.old_vaults().iter().map(|dir| size_of(dir)).sum(),
            disconnected,
            deletions: history::deleted_hashes(&self.vault.path)?.len(),
        })
    }

    /// Delete the pictures Fixer can make again when they're needed.
    pub fn clear_pictures(&self) -> Result<()> {
        let _busy = self.lock();
        self.cache.clear_pictures(&self.not_remakeable()?)
    }

    /// Delete what vaults that have gone left on this Mac. All of it was made from those vaults.
    pub fn clear_old_vaults(&self) -> Result<()> {
        for dir in self.old_vaults() {
            fs::remove_dir_all(dir)?;
        }
        Ok(())
    }

    /// Let every photo that was deleted for good be imported again.
    pub fn forget_deletions(&self) -> Result<()> {
        let _editing = self.lock_edits();
        history::forget_deletions(&self.vault.path, |_| true)
    }

    /// Only the ones seen in a source's folder. Edits are locked.
    pub(super) fn forget_deletions_from(&self, source_id: &str) -> Result<()> {
        let seen = self.seen_in(source_id)?;
        history::forget_deletions(&self.vault.path, |hash| seen.contains(hash))
    }

    /// How many photos from a source's folder were deleted for good.
    pub fn deletions_from(&self, source_id: &str) -> Result<usize> {
        let deleted = history::deleted_hashes(&self.vault.path)?;
        Ok(self.seen_in(source_id)?.intersection(&deleted).count())
    }

    /// The hashes of the files a source's folder has had.
    fn seen_in(&self, source_id: &str) -> Result<HashSet<String>> {
        let source = source::load(&self.vault.path, source_id)?;
        self.index.hashes_in(&source.path.to_string_lossy())
    }

    /// The hashes of photos whose originals can't be read now.
    fn not_remakeable(&self) -> Result<HashSet<String>> {
        let mut hashes = HashSet::new();
        for row in self.index.linked("")? {
            let original = self.original(&self.vault.path.join(&row.path));
            if !original.is_ok_and(|file| Original::of(&file) == Original::Here) {
                hashes.insert(row.hash);
            }
        }
        Ok(hashes)
    }

    fn old_vaults(&self) -> Vec<PathBuf> {
        let beside = self.dir.parent().and_then(|dir| fs::read_dir(dir).ok());
        let dirs = beside.into_iter().flatten().flatten().map(|entry| entry.path());
        dirs.filter(|dir| *dir != self.dir && has_gone(dir)).collect()
    }
}

/// Whether the vault `dir` was made for isn't where it was last opened. One on a disk that isn't
/// connected may come back.
fn has_gone(dir: &Path) -> bool {
    let Ok(Some(VaultPath { path })) = files::read_json(&vault_path_file(dir)) else { return false };
    let id = dir.file_name().unwrap_or_default().to_string_lossy();
    !linked::is_unplugged(&path) && !Vault::open(&path).is_ok_and(|vault| vault.id == id)
}

fn size_of(dir: &Path) -> u64 {
    let entries = fs::read_dir(dir).into_iter().flatten().flatten();
    entries
        .map(|entry| match entry.metadata() {
            Ok(meta) if meta.is_dir() => size_of(&entry.path()),
            Ok(meta) => meta.len(),
            Err(_) => 0,
        })
        .sum()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::test_support::*;
    use crate::library::{ImportOptions, Library};
    use crate::vault::edit::Edit;

    fn delete_for_good(library: &Library, id: i64) {
        library.edit_assets(&[id], &Edit::Deleted(true)).unwrap();
        assert_eq!(library.delete_for_good(&[id]).unwrap().deleted, 1);
    }

    fn copying() -> Drive {
        let drive = Drive::unsynced();
        drive.library.set_linked(&drive.id, false).unwrap();
        assert_eq!(drive.sync().imported, 3);
        drive
    }

    #[test]
    fn a_folder_removed_and_forgotten_brings_back_what_was_deleted() {
        let drive = copying();
        let library = &drive.library;
        delete_for_good(library, drive.photo("01.jpg").id);
        assert_eq!((library.storage().unwrap().deletions, drive.sync().imported), (1, 0));

        let other = copy_fixture("scans", &drive.tmp.path().join("Other"));
        fs::write(other.join("other.jpg"), [fs::read(other.join("01.jpg")).unwrap(), vec![1]].concat())
            .unwrap();
        library.import(&other, &ImportOptions::default(), |_, _| {}).unwrap();
        delete_for_good(library, drive.photo("other.jpg").id);
        let seen = if cfg!(target_os = "macos") { 1 } else { 0 };
        assert_eq!(library.deletions_from(&drive.id).unwrap(), seen);

        library.remove_source(&drive.id, true).unwrap();
        assert_eq!(library.storage().unwrap().deletions, 2 - seen, "another folder's stay deleted");
        let id = link(library, &drive.path);
        library.set_linked(&id, false).unwrap();
        let again = library.sync_source(&id, ImportOptions::default(), |_, _| {}).unwrap();
        assert_eq!(again.imported, seen);

        library.forget_deletions().unwrap();
        assert_eq!(library.storage().unwrap().deletions, 0);
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn clearing_keeps_pictures_that_cannot_be_made_again() {
        let drive = Drive::new();
        let library = &drive.library;
        for asset in library.assets().unwrap() {
            library.preview(asset.id).unwrap();
        }
        let copied = copy_fixture("scans", &drive.tmp.path().join("Other"));
        fs::write(copied.join("own.jpg"), [fs::read(copied.join("01.jpg")).unwrap(), vec![1]].concat())
            .unwrap();
        library.import(&copied, &ImportOptions::default(), |_, _| {}).unwrap();
        let own = library.preview(drive.photo("own.jpg").id).unwrap();
        drive.unplug();

        let before = library.storage().unwrap();
        assert!(before.kept > 0 && before.kept < before.pictures);
        library.clear_pictures().unwrap();
        let after = library.storage().unwrap();
        assert_eq!((after.pictures, after.kept), (before.kept, before.kept));
        assert!(!own.exists());
        assert!(library.preview(drive.photo("01.jpg").id).unwrap().exists());
        assert!(library.preview(drive.photo("own.jpg").id).unwrap().exists(), "made again when needed");
        assert!(Path::new(&drive.photo("own.jpg").thumb.unwrap()).exists());

        let thumb = drive.photo("own.jpg").thumb.unwrap();
        delete_for_good(library, drive.photo("own.jpg").id);
        assert!(!own.exists() && !Path::new(&thumb).exists());
    }

    #[test]
    fn a_disconnected_folder_is_listed_until_it_is_erased() {
        let drive = Drive::new();
        let library = &drive.library;
        library.remove_source(&drive.id, false).unwrap();
        let storage = library.storage().unwrap();
        let [kept] = &storage.disconnected[..] else { panic!("{storage:?}") };
        assert_eq!((kept.photos, kept.name.as_str()), (3, "Drive"));
        assert!(kept.size > 0);
        library.remove_source(&kept.id, true).unwrap();
        assert!(library.storage().unwrap().disconnected.is_empty());
        assert_eq!(fs::read_dir(&drive.path).unwrap().count(), 3);
    }

    #[test]
    fn only_vaults_that_have_gone_leave_something_to_clear() {
        let tmp = tempfile::tempdir().unwrap();
        let open = |name: &str| {
            let path = tmp.path().join(name);
            fs::create_dir_all(&path).unwrap();
            let vault = Vault::create(&path).unwrap();
            let dir = tmp.path().join("app").join(&vault.id);
            (Library::open(vault, &dir).unwrap(), path, dir)
        };
        let (library, _, own) = open("Open");
        let (_, _, here) = open("Here");
        let (_, gone_path, gone) = open("Gone");
        let unknown = tmp.path().join("app/something-else");
        fs::create_dir_all(&unknown).unwrap();
        assert_eq!(library.storage().unwrap().old_vaults, 0);
        fs::rename(gone_path, tmp.path().join("Trash")).unwrap();
        assert!(library.storage().unwrap().old_vaults > 0);
        library.clear_old_vaults().unwrap();
        assert!(own.exists() && here.exists() && unknown.exists() && !gone.exists());
    }
}
