use crate::error::Result;
use std::path::Path;

/// Move a file to the Mac's Trash, where Finder's Put Back can return it.
#[cfg(all(target_os = "macos", not(test)))]
pub fn put(path: &Path) -> Result<()> {
    use crate::error::Error;
    use objc2_foundation::{NSFileManager, NSURL};

    objc2::rc::autoreleasepool(|_| {
        let url = NSURL::from_file_path(path).ok_or_else(|| Error::invalid("Not a file path."))?;
        NSFileManager::defaultManager()
            .trashItemAtURL_resultingItemURL_error(&url, None)
            .map_err(|e| Error::invalid(e.localizedDescription().to_string()))
    })
}

#[cfg(all(not(target_os = "macos"), not(test)))]
pub fn put(_path: &Path) -> Result<()> {
    Err(crate::error::Error::Unsupported)
}

/// Tests only have temp files, which must not end up in anyone's Trash.
#[cfg(test)]
pub fn put(path: &Path) -> Result<()> {
    let removed = if path.is_dir() { std::fs::remove_dir_all(path) } else { std::fs::remove_file(path) };
    Ok(removed?)
}
