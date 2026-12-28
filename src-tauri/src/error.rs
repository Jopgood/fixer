//! One error type for the core. The page shows the message as it is, so variants that
//! reach the person (`Invalid`, `Media`, `Ai`, `Update`) are written for them, not for a log.

use serde::{Serialize, Serializer};
use std::path::PathBuf;

#[derive(Debug, thiserror::Error)]
pub enum Error {
    /// Something the person can put right: a bad date, an empty name, the wrong folder.
    #[error("{0}")]
    Invalid(String),
    /// Asked to stop, by whoever is waiting for the result.
    #[error("Stopped.")]
    Stopped,
    #[error("No vault is open.")]
    NoVault,
    /// ImageIO or the Keychain, on a machine that isn't a Mac.
    #[cfg_attr(target_os = "macos", allow(dead_code, reason = "made only off macOS"))]
    #[error("Fixer can't do that on this computer.")]
    Unsupported,
    /// A photo ImageIO couldn't read or write.
    #[cfg_attr(not(target_os = "macos"), allow(dead_code, reason = "made by ImageIO"))]
    #[error("{0}")]
    Media(String),
    #[error("{0}")]
    Ai(String),
    /// Smart search: its download, or its model.
    #[error("{0}")]
    Search(String),
    /// Checking for, downloading or installing a new version of Fixer.
    #[error("{0}")]
    Update(String),
    #[error("{}: {source}", path.display())]
    Sidecar { path: PathBuf, source: xmp_toolkit::XmpError },
    #[error(transparent)]
    Xmp(#[from] xmp_toolkit::XmpError),
    #[error(transparent)]
    Io(#[from] std::io::Error),
    #[error(transparent)]
    Json(#[from] serde_json::Error),
    #[error(transparent)]
    Index(#[from] rusqlite::Error),
    #[error(transparent)]
    Tauri(#[from] tauri::Error),
}

pub type Result<T, E = Error> = std::result::Result<T, E>;

impl Error {
    pub fn invalid(message: impl Into<String>) -> Self {
        Error::Invalid(message.into())
    }
}

/// Commands hand errors to the page as their message, which is what it shows.
impl Serialize for Error {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.collect_str(self)
    }
}
