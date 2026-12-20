use crate::error::Result;
use std::path::Path;

#[cfg(target_os = "macos")]
pub fn reveal(path: &Path) -> Result<()> {
    std::process::Command::new("open").arg("-R").arg(path).spawn()?;
    Ok(())
}

#[cfg(not(target_os = "macos"))]
pub fn reveal(_path: &Path) -> Result<()> {
    Err(crate::error::Error::Unsupported)
}
