//! An open vault with its index on this Mac: everything Fixer does to a library.
//! Every change is written to the vault first (a sidecar or a record in `.fixer/`) and
//! the index follows, so if a write fails the index never claims otherwise.

mod edits;
mod import;
mod rebuild;
mod rolls;
mod smart;
mod suggest;

pub use edits::FrameOverrides;
pub use import::ImportReport;
pub use rolls::RollWithCount;
pub use suggest::{SuggestEstimate, SuggestReport, suggest};

use crate::ai;
use crate::error::Result;
use crate::index::{Asset, Cache, Index, IndexRow};
use crate::media;
use crate::vault::collection::{self, Collection};
use crate::vault::kit::{self, Kit};
use crate::vault::sidecar::{self, Sidecar};
use crate::vault::{Vault, relative_path, roll};
use std::path::{Path, PathBuf};

pub struct Library {
    vault: Vault,
    index: Index,
    cache: Cache,
    /// This vault's folder on this Mac, outside the vault: index, cache, AI settings.
    dir: PathBuf,
}

impl Library {
    /// Open `vault` with its index in `dir`, rebuilding the index first if it's new.
    pub fn open(vault: Vault, dir: &Path) -> Result<Library> {
        let library =
            Library { index: Index::open(dir)?, cache: Cache::new(dir), dir: dir.to_path_buf(), vault };
        if library.index.is_new() {
            // ponytail: a big vault takes a while here; report progress if that's ever felt.
            library.rebuild()?;
        }
        Ok(library)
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
        collection::save(&self.vault.path, collection)
    }

    pub fn kit(&self) -> Result<Kit> {
        kit::load(&self.vault.path)
    }

    pub fn save_kit(&self, kit: &Kit) -> Result<()> {
        kit::save(&self.vault.path, kit)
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
        let mut sidecar = sidecar::read_or_new(photo)?;
        change(&mut sidecar);
        sidecar::write(photo, &sidecar)?;
        self.reindex(photo)?;
        Ok(sidecar)
    }

    /// Bring one photo's index row up to date with its sidecar, file and roll.
    fn reindex(&self, photo: &Path) -> Result<()> {
        let sidecar = sidecar::read_or_new(photo)?;
        let roll = roll::load(&self.vault.path, &sidecar.roll_id)?;
        let info = media::read(photo).unwrap_or_default();
        self.index.upsert(&IndexRow::new(
            relative_path(&self.vault.path, photo),
            sidecar,
            info,
            roll.as_ref(),
        ))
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
        Library::open(vault, &tmp.path().join("index")).unwrap()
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
