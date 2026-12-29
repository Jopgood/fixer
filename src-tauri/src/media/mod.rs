//! What a file is, and what can be read from it: EXIF and thumbnails. On a Mac this goes
//! through ImageIO, which reads JPEG, HEIC, TIFF, PNG, DNG and nearly every camera RAW.

#[cfg(target_os = "macos")]
mod imageio;
#[cfg(target_os = "macos")]
mod look;
#[cfg_attr(not(target_os = "macos"), allow(dead_code, reason = "used by look"))]
mod sharpness;
#[cfg(not(target_os = "macos"))]
mod unsupported;

#[cfg(target_os = "macos")]
pub use imageio::{full_size, read, thumbnail};
#[cfg(target_os = "macos")]
pub use look::look;
#[cfg(not(target_os = "macos"))]
pub use unsupported::{full_size, look, read, thumbnail};

use std::path::Path;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Photo,
    /// Skipped on import and counted, so the person knows they were left behind.
    Video,
    Other,
}

const RAW: &[&str] = &[
    "dng", "arw", "srf", "sr2", "cr2", "cr3", "crw", "nef", "nrw", "raf", "orf", "rw2", "pef", "srw", "x3f",
    "3fr", "iiq", "erf", "mos", "rwl",
];
const OTHER_PHOTO: &[&str] = &["jpg", "jpeg", "png", "tif", "tiff", "heic", "heif", "hif", "webp"];
const VIDEO: &[&str] =
    &["mov", "mp4", "m4v", "avi", "mts", "m2ts", "3gp", "mkv", "wmv", "mpg", "mpeg", "webm"];

fn extension(path: &Path) -> String {
    path.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default()
}

pub fn kind(path: &Path) -> Kind {
    let ext = extension(path);
    if RAW.contains(&ext.as_str()) || OTHER_PHOTO.contains(&ext.as_str()) {
        Kind::Photo
    } else if VIDEO.contains(&ext.as_str()) {
        Kind::Video
    } else {
        Kind::Other
    }
}

#[cfg_attr(not(target_os = "macos"), allow(dead_code, reason = "used by ImageIO"))]
pub fn is_raw(path: &Path) -> bool {
    RAW.contains(&extension(path).as_str())
}

/// What a photo's own file says about it.
#[derive(Debug, Default, Clone, PartialEq)]
pub struct Info {
    pub width: Option<i64>,
    pub height: Option<i64>,
    /// EXIF DateTimeOriginal as `YYYY-MM-DDTHH:MM:SS` (camera local time, no zone).
    pub captured_at: Option<String>,
    pub camera: Option<String>,
    pub lens: Option<String>,
}

/// How a photo looks, for finding the ones like it and the sharpest of them.
#[derive(Debug, Clone, PartialEq)]
pub struct Look {
    /// A vector of length 1, nearer another's the more alike the two photos are.
    pub likeness: Vec<f32>,
    /// Only means something beside another photo of the same thing.
    pub sharpness: f32,
}

/// `2026:10:19 20:12:00` → `2026-10-19T20:12:00`. Rejects the all-zero placeholder.
#[cfg_attr(not(target_os = "macos"), allow(dead_code, reason = "used by ImageIO"))]
pub fn exif_date(s: &str) -> Option<String> {
    let b = s.as_bytes();
    if b.len() < 19 || s.starts_with("0000") || b[4] != b':' || b[10] != b' ' {
        return None;
    }
    Some(format!("{}-{}-{}T{}", &s[0..4], &s[5..7], &s[8..10], &s[11..19]))
}

/// EXIF splits the camera into make and model, and many models repeat the make:
/// `Canon` + `Canon EOS R6` → `Canon EOS R6`, `NIKON` + `FM2` → `NIKON FM2`.
#[cfg_attr(not(target_os = "macos"), allow(dead_code, reason = "used by ImageIO"))]
pub fn camera_name(make: Option<String>, model: Option<String>) -> Option<String> {
    match (make, model) {
        (Some(make), Some(model)) if model.to_lowercase().starts_with(&make.to_lowercase()) => Some(model),
        (Some(make), Some(model)) => Some(format!("{make} {model}")),
        (make, model) => make.or(model),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exif_dates() {
        assert_eq!(exif_date("2026:10:19 20:12:00").as_deref(), Some("2026-10-19T20:12:00"));
        assert_eq!(exif_date("0000:00:00 00:00:00"), None);
        assert_eq!(exif_date("garbage"), None);
    }

    #[test]
    fn kinds_by_extension() {
        assert_eq!(kind(Path::new("DSC_4812.ARW")), Kind::Photo);
        assert_eq!(kind(Path::new("a.jpeg")), Kind::Photo);
        assert_eq!(kind(Path::new("clip.MOV")), Kind::Video);
        assert_eq!(kind(Path::new("notes.txt")), Kind::Other);
        assert!(is_raw(Path::new("x.nef")) && !is_raw(Path::new("x.jpg")));
    }

    #[test]
    fn camera_names() {
        let s = |v: &str| Some(v.to_string());
        assert_eq!(camera_name(s("Canon"), s("Canon EOS R6")), s("Canon EOS R6"));
        assert_eq!(camera_name(s("NIKON"), s("FM2")), s("NIKON FM2"));
        assert_eq!(camera_name(None, s("FM2")), s("FM2"));
    }
}
