//! An open vault with its index on this Mac: everything Fixer does to a library.
//! Every change is written to the vault first (a sidecar or a record in `.fixer/`) and
//! the index follows, so if a write fails the index never claims otherwise.

mod copy_links;
mod deleted;
mod edits;
mod import;
mod linked;
mod origin;
mod replace;
mod reviews;
mod rolls;
mod similar;
mod smart;
mod sources;
mod stop;
mod storage;
mod suggest;
mod sync;

pub use copy_links::{CopyReport, LinkedPhotos, Links};
pub use deleted::DeleteReport;
pub use import::{ImportOptions, ImportReport, SETTLES_IN};
pub use origin::CopiedFrom;
pub use replace::{Copies, ReplaceReport};
pub use reviews::{NewReview, OpenReview};
pub use similar::Similar;
pub use sources::{FolderScan, NewFolder, SourcePreview, SourceState, Sync};
pub use storage::Storage;
pub use suggest::{SuggestEstimate, SuggestReport, suggest};
pub use sync::SyncReport;

use crate::ai;
use crate::error::Result;
use crate::index::{Asset, Cache, Index, IndexRow};
use crate::media;
use crate::vault::collection::{self, Collection};
use crate::vault::kit::{self, Kit};
use crate::vault::saved_view::{self, SavedView};
use crate::vault::sidebar::{self, SidebarOrder};
use crate::vault::sidecar::{self, Sidecar};
use crate::vault::{self, Vault, relative_path};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, LazyLock, Mutex, MutexGuard, PoisonError, Weak};
use std::time::SystemTime;
use stop::Stop;

pub struct Library {
    vault: Vault,
    index: Index,
    cache: Cache,
    /// This vault's folder on this Mac, outside the vault: index, cache, AI settings.
    dir: PathBuf,
    locks: Arc<Locks>,
}

/// Shared by every `Library` open on the same vault: work started before the vault was
/// closed can still be running when it's opened again.
#[derive(Default)]
struct Locks {
    /// Held by a sync or an import, so one never reads files the other is halfway through.
    busy: Mutex<()>,
    /// Held while a sidecar or a record in `.fixer/` is changed, so two changes can't
    /// interleave. Taken after `busy` when both are needed.
    editing: Mutex<()>,
    /// The id of the source syncing by itself now.
    syncing: Mutex<Option<String>>,
    stop_import: Stop,
    stop_scan: Stop,
}

impl Locks {
    fn of(dir: &Path) -> Arc<Locks> {
        static OPEN: LazyLock<Mutex<HashMap<PathBuf, Weak<Locks>>>> = LazyLock::new(Mutex::default);
        let mut open = OPEN.lock().unwrap_or_else(PoisonError::into_inner);
        if let Some(locks) = open.get(dir).and_then(Weak::upgrade) {
            return locks;
        }
        let locks = Arc::<Locks>::default();
        open.insert(dir.to_path_buf(), Arc::downgrade(&locks));
        locks
    }
}

impl Library {
    /// Open `vault` with its index in `dir`. The index catches up at the next `sync`.
    pub fn open(vault: Vault, dir: &Path) -> Result<Library> {
        let cache = Cache::new(dir);
        cache.clear_folder_thumbs();
        if let Err(e) = storage::note_vault(dir, &vault) {
            eprintln!("noting where the vault is: {e}");
        }
        Ok(Library { index: Index::open(dir)?, cache, dir: dir.to_path_buf(), vault, locks: Locks::of(dir) })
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
        let hash = sidecar::read_or_new(&photo)?.hash;
        self.cache.preview(&self.image(&photo, &hash)?, &hash)
    }

    /// The photo at full size as a JPEG, for zooming in; made the first time it's asked for.
    pub fn full_preview(&self, id: i64) -> Result<PathBuf> {
        let photo = self.photo(id)?;
        let hash = sidecar::read_or_new(&photo)?.hash;
        match self.cache.find_full(&hash) {
            Some(full) => Ok(full),
            None => self.cache.full(&self.readable(&photo)?, &hash),
        }
    }

    pub fn collections(&self) -> Result<Vec<Collection>> {
        collection::load_all(&self.vault.path)
    }

    pub fn save_collection(&self, collection: Collection) -> Result<Collection> {
        let _editing = self.lock_edits();
        collection::save(&self.vault.path, collection)
    }

    pub fn saved_views(&self) -> Result<Vec<SavedView>> {
        saved_view::load_all(&self.vault.path)
    }

    pub fn save_view(&self, view: SavedView) -> Result<SavedView> {
        let _editing = self.lock_edits();
        saved_view::save(&self.vault.path, view)
    }

    pub fn rename_saved_view(&self, id: &str, name: String) -> Result<SavedView> {
        let _editing = self.lock_edits();
        saved_view::rename(&self.vault.path, id, name)
    }

    pub fn remove_saved_view(&self, id: &str) -> Result<SavedView> {
        let _editing = self.lock_edits();
        saved_view::remove(&self.vault.path, id)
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

    /// The same as `update_sidecar`, wherever the photo is by then: replacing a copy moves it.
    fn update_photo(&self, id: i64, change: impl FnOnce(&mut Sidecar)) -> Result<Sidecar> {
        let _editing = self.lock_edits();
        self.write_sidecar(&self.photo(id)?, |sidecar| {
            change(sidecar);
            None
        })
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
        self.write_sidecar(photo, merge)
    }

    /// Edits are locked.
    fn write_sidecar(
        &self,
        photo: &Path,
        merge: impl FnOnce(&mut Sidecar) -> Option<SystemTime>,
    ) -> Result<Sidecar> {
        let mut sidecar = sidecar::read_or_new(photo)?;
        let changed = merge(&mut sidecar);
        sidecar::write_as_of(photo, &sidecar, changed)?;
        self.reindex(photo)?;
        Ok(sidecar)
    }

    /// Bring one photo's index row up to date with its sidecar and file.
    fn reindex(&self, photo: &Path) -> Result<()> {
        // Stamped before reading, so a change made during the read is caught next time.
        let stamp = self.stamp(photo);
        let path = relative_path(&self.vault.path, photo);
        let sidecar = sidecar::read_or_new(photo)?;
        if self.link(photo).is_some() {
            if let Some(preview) = self.cache.find_preview(&sidecar.hash) {
                self.cache.ensure_thumb(&preview, &sidecar.hash);
            }
            let info = sidecar.linked_file.clone().unwrap_or_default().info;
            return self.index.upsert(&IndexRow::new(path, sidecar, info, stamp));
        }
        self.cache.ensure_thumb(photo, &sidecar.hash);
        // Reading a file iCloud has offloaded downloads all of it, so an unchanged photo's
        // details come from the index.
        let info = match self.index.indexed(&path)? {
            Some((old, info)) if old.split(' ').next() == stamp.split(' ').next() => info,
            _ => media::read(photo).unwrap_or_default(),
        };
        self.index.upsert(&IndexRow::new(path, sidecar, info, stamp))
    }

    /// What a photo's index row is read from: the photo and its sidecar. When the stamp
    /// differs from the one in the index, the row is out of date.
    fn stamp(&self, photo: &Path) -> String {
        format!("{} {}", vault::stamp(photo), vault::stamp(&sidecar::path_for(photo)))
    }

    fn lock(&self) -> MutexGuard<'_, ()> {
        self.locks.busy.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn lock_edits(&self) -> MutexGuard<'_, ()> {
        self.locks.editing.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

#[cfg(test)]
pub(crate) mod test_support {
    use super::*;
    use crate::vault::edit::Edit;
    use crate::vault::linked::Original;
    use crate::vault::source::Source;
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

    #[cfg(target_os = "macos")]
    pub fn set_online_only(file: &Path, on: bool) {
        let flag = if on { "nodump" } else { "dump" };
        assert!(std::process::Command::new("chflags").arg(flag).arg(file).status().unwrap().success());
    }

    /// A folder linked to the vault.
    pub struct Drive {
        pub tmp: tempfile::TempDir,
        pub library: Library,
        pub path: PathBuf,
        pub id: String,
    }

    impl Drive {
        /// A linked folder of 01.jpg to 03.jpg.
        pub fn new() -> Drive {
            let drive = Drive::unsynced();
            assert_eq!(drive.sync().imported, 3);
            drive
        }

        pub fn unsynced() -> Drive {
            let (tmp, library) = new_library();
            let path = copy_fixture("scans", &tmp.path().join("Drive")).canonicalize().unwrap();
            // The fixtures are all the same size, so only their times tell them apart.
            for (name, minutes) in [("01.jpg", 1), ("02.jpg", 2), ("03.jpg", 3)] {
                let taken =
                    std::time::UNIX_EPOCH + std::time::Duration::from_secs(1_700_000_000 + minutes * 60);
                fs::File::options().write(true).open(path.join(name)).unwrap().set_modified(taken).unwrap();
            }
            let id = link(&library, &path);
            Drive { tmp, library, path, id }
        }

        pub fn sync(&self) -> ImportReport {
            let report = self.library.sync_source(&self.id, ImportOptions::default(), |_, _| {}).unwrap();
            assert_eq!(report.failed, Vec::<String>::new());
            report
        }

        pub fn unplug(&self) {
            fs::rename(&self.path, self.away()).unwrap();
        }

        pub fn plug_in(&self) {
            fs::rename(self.away(), &self.path).unwrap();
        }

        pub fn away(&self) -> PathBuf {
            self.tmp.path().join("Unplugged")
        }

        pub fn photo(&self, name: &str) -> Asset {
            let photos = self.library.assets().unwrap();
            photos.into_iter().find(|photo| photo.path.ends_with(name)).unwrap()
        }

        pub fn original(&self, name: &str) -> Original {
            self.photo(name).link.unwrap().original
        }

        pub fn edit(&self, name: &str, edit: Edit) {
            self.library.edit_assets(&[self.photo(name).id], &edit).unwrap();
        }

        pub fn source(&self) -> Source {
            self.library.sources().unwrap().into_iter().next().unwrap().source
        }
    }

    pub fn link(library: &Library, path: &Path) -> String {
        let source = Source { name: "Drive".into(), path: path.into(), linked: true, ..Default::default() };
        library.save_source(source).unwrap().source.id
    }
}
