//! What the app holds while it runs: where its own files go, the open library, and the
//! switch that cancels an AI run.

use crate::error::{Error, Result};
use crate::library::Library;
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, PoisonError, RwLock};

pub struct AppState {
    /// `~/Library/Application Support/Fixer`: app settings, plus one folder per vault.
    app_dir: PathBuf,
    library: RwLock<Option<Arc<Library>>>,
    pub cancel_suggest: Arc<AtomicBool>,
}

impl AppState {
    pub fn new(app_dir: PathBuf) -> AppState {
        AppState { app_dir, library: RwLock::default(), cancel_suggest: Arc::default() }
    }

    pub fn app_dir(&self) -> &Path {
        &self.app_dir
    }

    /// The open library. Commands hold their own handle, so opening another vault
    /// doesn't pull it from under work already running.
    pub fn library(&self) -> Result<Arc<Library>> {
        self.library.read().unwrap_or_else(PoisonError::into_inner).clone().ok_or(Error::NoVault)
    }

    pub fn set_library(&self, library: Library) {
        *self.library.write().unwrap_or_else(PoisonError::into_inner) = Some(Arc::new(library));
    }
}
