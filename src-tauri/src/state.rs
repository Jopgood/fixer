//! What the app holds while it runs: where its own files go, the open library, the
//! switch that cancels an AI run, smart search's model once loaded, and a downloaded update.

use crate::error::{Error, Result};
use crate::library::Library;
use crate::search::{self, Clip};
use crate::updates::Updates;
use crate::watch::Watcher;
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex, PoisonError, RwLock};

pub struct AppState {
    /// `~/Library/Application Support/Fixer`: app settings, plus one folder per vault.
    app_dir: PathBuf,
    library: RwLock<Option<Arc<Library>>>,
    watcher: Mutex<Option<Watcher>>,
    pub cancel_suggest: Arc<AtomicBool>,
    clip: Mutex<Option<Arc<Clip>>>,
    /// Smart search is taking in photos; a second run waits its turn by not starting.
    pub embedding: Arc<AtomicBool>,
    /// Smart search's model is downloading; a second download is refused.
    pub installing: Arc<AtomicBool>,
    pub updates: Updates,
}

impl AppState {
    pub fn new(app_dir: PathBuf) -> AppState {
        AppState {
            app_dir,
            library: RwLock::default(),
            watcher: Mutex::default(),
            cancel_suggest: Arc::default(),
            clip: Mutex::default(),
            embedding: Arc::default(),
            installing: Arc::default(),
            updates: Updates::default(),
        }
    }

    pub fn app_dir(&self) -> &Path {
        &self.app_dir
    }

    /// The open library. Commands hold their own handle, so opening another vault
    /// doesn't pull it from under work already running.
    pub fn library(&self) -> Result<Arc<Library>> {
        self.library.read().unwrap_or_else(PoisonError::into_inner).clone().ok_or(Error::NoVault)
    }

    /// Make `library` current, watched by `watcher`, which stops watching the last one.
    pub fn set_library(&self, library: Arc<Library>, watcher: Option<Watcher>) {
        *self.library.write().unwrap_or_else(PoisonError::into_inner) = Some(library);
        *self.watcher.lock().unwrap_or_else(PoisonError::into_inner) = watcher;
    }

    /// Smart search's model, loaded the first time it's needed.
    pub fn clip(&self) -> Result<Arc<Clip>> {
        let mut clip = self.clip.lock().unwrap_or_else(PoisonError::into_inner);
        if clip.is_none() {
            let dir = search::model_dir(&self.app_dir);
            if !search::installed(&dir) {
                return Err(Error::Search("Smart search is off. Turn it on in Settings.".into()));
            }
            *clip = Some(Arc::new(Clip::load(&dir)?));
        }
        Ok(clip.clone().expect("just loaded"))
    }

    pub fn forget_clip(&self) {
        *self.clip.lock().unwrap_or_else(PoisonError::into_inner) = None;
    }
}
