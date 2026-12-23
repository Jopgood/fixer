//! The versions iCloud Drive keeps when two Macs change a file before syncing. It picks one
//! as the file and hides the others behind it, where only macOS's file-version API sees them.

use std::path::{Path, PathBuf};
use std::time::SystemTime;

pub struct Version {
    pub path: PathBuf,
    pub modified: SystemTime,
    #[cfg(target_os = "macos")]
    source: Option<objc2::rc::Retained<objc2_foundation::NSFileVersion>>,
}

impl Version {
    #[cfg(test)]
    pub fn new(path: PathBuf, modified: SystemTime) -> Version {
        Version {
            path,
            modified,
            #[cfg(target_os = "macos")]
            source: None,
        }
    }

    /// Tell iCloud this version has been dealt with, on every Mac. It isn't deleted.
    pub fn resolve(&self) {
        #[cfg(target_os = "macos")]
        if let Some(source) = &self.source {
            source.setResolved(true);
        }
    }
}

/// Versions of `file` nobody has dealt with yet. One still downloading is left out.
#[cfg(target_os = "macos")]
pub fn unresolved(file: &Path) -> Vec<Version> {
    use objc2_foundation::{NSFileVersion, NSURL};
    use std::time::Duration;

    objc2::rc::autoreleasepool(|_| {
        let Some(url) = NSURL::from_file_path(file) else { return Vec::new() };
        let Some(versions) = NSFileVersion::unresolvedConflictVersionsOfItemAtURL(&url) else {
            return Vec::new();
        };
        versions
            .iter()
            .filter(|version| version.hasLocalContents())
            .filter_map(|version| {
                let since_1970 = version.modificationDate()?.timeIntervalSince1970();
                Some(Version {
                    path: version.URL().to_file_path()?,
                    modified: SystemTime::UNIX_EPOCH + Duration::try_from_secs_f64(since_1970).ok()?,
                    source: Some(version),
                })
            })
            .collect()
    })
}

#[cfg(not(target_os = "macos"))]
pub fn unresolved(_file: &Path) -> Vec<Version> {
    Vec::new()
}
