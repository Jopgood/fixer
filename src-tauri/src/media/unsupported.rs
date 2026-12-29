//! Off a Mac there's no ImageIO or Vision. The core still builds so its tests run anywhere; a
//! photo just gets no EXIF and no thumbnail, and is like no other.

use super::{Info, Look};
use crate::error::{Error, Result};
use std::path::Path;

pub fn read(_photo: &Path) -> Result<Info> {
    Err(Error::Unsupported)
}

pub fn thumbnail(_photo: &Path, _out: &Path, _max: i64) -> Result<()> {
    Err(Error::Unsupported)
}

pub fn full_size(_photo: &Path, _out: &Path) -> Result<()> {
    Err(Error::Unsupported)
}

pub fn look(_photo: &Path) -> Result<Look> {
    Err(Error::Unsupported)
}
