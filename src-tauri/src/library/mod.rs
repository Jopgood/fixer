//! An open vault with its index on this Mac: everything Fixer does to a library.
//! Every change is written to the vault first (a sidecar or a record in `.fixer/`) and
//! the index follows, so if a write fails the index never claims otherwise.

mod edits;
mod import;
mod rolls;
mod smart;
mod suggest;
mod sync;

pub use edits::FrameOverrides;
pub use import::ImportReport;
pub use rolls::RollWithCount;
pub use suggest::{SuggestEstimate, SuggestReport, suggest};
pub use sync::SyncReport;

use crate::ai;
use crate::error::Result;
use crate::index::{Asset, Cache, Index, IndexRow};
use crate::media;
use crate::vault::collection::{self, Collection};
use crate::vault::kit::{self, Kit};
use crate::vault::roll::{self, Roll};
use crate::vault::sidebar::{self, SidebarOrder};
use crate::vault::sidecar::{self, Sidecar};
use crate::vault::{self, Vault, relative_path};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::SystemTime;

pub struct Library {
    vault: Vault,
    index: Index,
    cache: Cache,
    /// This vault's folder on this Mac, outside the vault: index, cache, AI settings.
    dir: PathBuf,
    /// Held by a sync or an import, so one never reads files the other is halfway through.
    busy: Mutex<()>,
    /// Held while a sidecar or a record in `.fixer/` is changed, so two changes can't
    /// interleave. Taken after `busy` when both are needed.
    editing: Mutex<()>,
}

impl Library {
    /// Open `vault` with its index in `dir`. The index catches up at the next `sync`.
    pub fn open(vault: Vault, dir: &Path) -> Result<Library> {
        Ok(Library {
            index: Index::open(dir)?,
            cache: Cache::new(dir),
            dir: dir.to_path_buf(),
            vault,
            busy: Mutex::default(),
            editing: Mutex::default(),
        })
    }

    pub fn vault(&self) -> &Vault {
        &self.vault
    }

    pub fn assets(&self) -> Result<Vec<Asset>> {
        self.index.list(&self.cache)
    }

    /// A screen-sized copy of a photo for the loupe, made the first time it's asked for.
    pub fn preview(&self, id: i64) -> Result<PathBuf> {
        let photo = self.photo(id)?;
        self.cache.preview(&photo, &sidecar::read_or_new(&photo)?.hash)
    }

    /// The photo at full size as a JPEG, for zooming in; made the first time it's asked for.
    pub fn full_preview(&self, id: i64) -> Result<PathBuf> {
        let photo = self.photo(id)?;
        self.cache.full(&photo, &sidecar::read_or_new(&photo)?.hash)
    }

    pub fn collections(&self) -> Result<Vec<Collection>> {
        collection::load_all(&self.vault.path)
    }

    pub fn save_collection(&self, collection: Collection) -> Result<Collection> {
        let _editing = self.lock_edits();
        collection::save(&self.vault.path, collection)
    }

    pub fn kit(&self) -> Result<Kit> {
        kit::load(&self.vault.path)
    }

    pub fn save_kit(&self, kit: &Kit) -> Result<()> {
        let _editing = self.lock_edits();
        kit::save(&self.vault.path, kit)
    }

    pub fn sidebar_order(&self) -> SidebarOrder {
        sidebar::load(&self.vault.path)
    }

    pub fn save_sidebar_order(&self, order: &SidebarOrder) -> Result<()> {
        let _editing = self.lock_edits();
        sidebar::save(&self.vault.path, order)
    }

    pub fn ai_settings(&self) -> ai::Settings {
        ai::Settings::load(&self.dir)
    }

    pub fn save_ai_settings(&self, settings: &ai::Settings) -> Result<()> {
        settings.save(&self.dir)
    }

    fn photo(&self, id: i64) -> Result<PathBuf> {
        Ok(self.vault.path.join(self.index.path_of(id)?))
    }

    /// Read one photo's sidecar, change it, write it back, then reindex the photo.
    fn update_sidecar(&self, photo: &Path, change: impl FnOnce(&mut Sidecar)) -> Result<Sidecar> {
        self.update_sidecar_as_of(photo, |sidecar| {
            change(sidecar);
            None
        })
    }

    /// `merge` returns when the newest edit it folded in was made, which becomes the file's
    /// modified time. A merge isn't an edit, so it mustn't look newer than one.
    fn update_sidecar_as_of(
        &self,
        photo: &Path,
        merge: impl FnOnce(&mut Sidecar) -> Option<SystemTime>,
    ) -> Result<Sidecar> {
        let _editing = self.lock_edits();
        let mut sidecar = sidecar::read_or_new(photo)?;
        let changed = merge(&mut sidecar);
        sidecar::write_as_of(photo, &sidecar, changed)?;
        self.reindex(photo)?;
        Ok(sidecar)
    }

    /// Bring one photo's index row up to date with its sidecar, file and roll.
    fn reindex(&self, photo: &Path) -> Result<()> {
        // Stamped before reading, so a change made during the read is caught next time.
        let files = self.files_stamp(photo);
        let path = relative_path(&self.vault.path, photo);
        let sidecar = sidecar::read_or_new(photo)?;
        self.cache.ensure_thumb(photo, &sidecar.hash);
        let stamp = format!("{files} {}", roll::stamp(&self.vault.path, &sidecar.roll_id));
        let roll = roll::load(&self.vault.path, &sidecar.roll_id)?;
        // Reading a file iCloud has offloaded downloads all of it, so an unchanged photo's
        // details come from the index.
        let info = match self.index.indexed(&path)? {
            Some((old, info)) if old.split(' ').next() == files.split(' ').next() => info,
            _ => media::read(photo).unwrap_or_default(),
        };
        self.index.upsert(&IndexRow::new(path, sidecar, info, roll.as_ref(), stamp))
    }

    /// What a photo's index row is read from: the photo, its sidecar and its roll. When the
    /// stamp differs from the one in the index, the row is out of date.
    fn stamp(&self, photo: &Path, roll_id: &str) -> String {
        format!("{} {}", self.files_stamp(photo), roll::stamp(&self.vault.path, roll_id))
    }

    fn files_stamp(&self, photo: &Path) -> String {
        format!("{} {}", vault::stamp(photo), vault::stamp(&sidecar::path_for(photo)))
    }

    fn lock(&self) -> MutexGuard<'_, ()> {
        self.busy.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn lock_edits(&self) -> MutexGuard<'_, ()> {
        self.editing.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn save_roll(&self, roll: &Roll) -> Result<()> {
        let _editing = self.lock_edits();
        roll::save(&self.vault.path, roll)
    }
}

#[cfg(test)]
pub(crate) mod test_support {
    use super::*;
    use std::fs;

    pub fn fixtures(name: &str) -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures").join(name)
    }

    /// A temp folder holding an empty vault (`Vault/`) and its index (`index/`).
    pub fn new_library() -> (tempfile::TempDir, Library) {
        let tmp = tempfile::tempdir().unwrap();
        let vault = Vault::create(&tmp.path().join("Vault")).unwrap();
        let library = Library::open(vault, &tmp.path().join("index")).unwrap();
        (tmp, library)
    }

    /// Lose the whole index folder, then open the vault again: a fresh Mac, in effect.
    pub fn reopen_without_index(tmp: &tempfile::TempDir, library: Library) -> Library {
        let vault = library.vault().clone();
        drop(library);
        fs::remove_dir_all(tmp.path().join("index")).unwrap();
        let library = Library::open(vault, &tmp.path().join("index")).unwrap();
        library.sync(|_, _| {}).unwrap();
        library
    }

    /// A copy of a fixture folder, so a test can change it.
    pub fn copy_fixture(name: &str, to: &Path) -> PathBuf {
        let from = fixtures(name);
        for file in crate::vault::walk(&from).unwrap() {
            let dest = to.join(file.strip_prefix(&from).unwrap());
            fs::create_dir_all(dest.parent().unwrap()).unwrap();
            fs::copy(&file, dest).unwrap();
        }
        to.to_path_buf()
    }
}
