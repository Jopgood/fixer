//! EXIF and thumbnails through macOS ImageIO, which reads JPEG, HEIC, TIFF, PNG, DNG
//! and nearly every camera RAW, using embedded previews where it can.

use crate::{Res, err};
use objc2_core_foundation::{CFBoolean, CFDictionary, CFNumber, CFRetained, CFString, CFType, CFURL};
use objc2_image_io::*;
use std::path::Path;

#[derive(Debug, Default, Clone, PartialEq)]
pub struct Info {
    pub width: Option<i64>,
    pub height: Option<i64>,
    /// EXIF DateTimeOriginal as `YYYY-MM-DDTHH:MM:SS` (camera local time, no zone).
    pub captured_at: Option<String>,
    pub camera: Option<String>,
    pub lens: Option<String>,
}

type Dict = CFDictionary<CFString, CFType>;

fn source(path: &Path) -> Res<CFRetained<CGImageSource>> {
    let url = CFURL::from_file_path(path).ok_or("bad path")?;
    unsafe { CGImageSource::with_url(&url, None) }.ok_or_else(|| format!("can't read {}", path.display()))
}

fn sub(d: &Dict, key: &CFString) -> Option<CFRetained<Dict>> {
    let v = d.get(key)?.downcast::<CFDictionary>().ok()?;
    Some(unsafe { CFRetained::cast_unchecked(v) })
}

fn string(d: &Dict, key: &CFString) -> Option<String> {
    let s = d.get(key)?.downcast::<CFString>().ok()?.to_string();
    let s = s.trim();
    (!s.is_empty()).then(|| s.to_string())
}

fn int(d: &Dict, key: &CFString) -> Option<i64> {
    d.get(key)?.downcast::<CFNumber>().ok()?.as_i64()
}

pub fn read(path: &Path) -> Res<Info> {
    let src = source(path)?;
    let Some(props) = (unsafe { src.properties_at_index(0, None) }) else { return Ok(Info::default()) };
    let props: &Dict = unsafe { props.cast_unchecked() };
    let exif = unsafe { sub(props, kCGImagePropertyExifDictionary) };
    let tiff = unsafe { sub(props, kCGImagePropertyTIFFDictionary) };

    let captured_at = exif
        .as_deref()
        .and_then(|e| string(e, unsafe { kCGImagePropertyExifDateTimeOriginal }))
        .and_then(|s| exif_date(&s));
    let make = tiff.as_deref().and_then(|t| string(t, unsafe { kCGImagePropertyTIFFMake }));
    let model = tiff.as_deref().and_then(|t| string(t, unsafe { kCGImagePropertyTIFFModel }));
    let camera = match (make, model) {
        // "Canon" + "Canon EOS R6" -> "Canon EOS R6"
        (Some(ma), Some(mo)) if mo.to_lowercase().starts_with(&ma.to_lowercase()) => Some(mo),
        (Some(ma), Some(mo)) => Some(format!("{ma} {mo}")),
        (ma, mo) => ma.or(mo),
    };
    Ok(Info {
        width: int(props, unsafe { kCGImagePropertyPixelWidth }),
        height: int(props, unsafe { kCGImagePropertyPixelHeight }),
        captured_at,
        camera,
        lens: exif.as_deref().and_then(|e| string(e, unsafe { kCGImagePropertyExifLensModel })),
    })
}

/// `2026:10:19 20:12:00` -> `2026-10-19T20:12:00`. Rejects the all-zero placeholder.
fn exif_date(s: &str) -> Option<String> {
    let b = s.as_bytes();
    if b.len() < 19 || s.starts_with("0000") || b[4] != b':' || b[10] != b' ' {
        return None;
    }
    Some(format!("{}-{}-{}T{}", &s[0..4], &s[5..7], &s[8..10], &s[11..19]))
}

const RAW: &[&str] = &[
    "dng", "arw", "srf", "sr2", "cr2", "cr3", "crw", "nef", "nrw", "raf", "orf", "rw2", "pef", "srw", "x3f",
    "3fr", "iiq", "erf", "mos", "rwl",
];

/// Write an orientation-corrected JPEG no larger than `max` px on its long edge.
pub fn thumbnail(path: &Path, out: &Path, max: i64) -> Res<()> {
    let src = source(path)?;
    let ext = path.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    // ponytail: RAWs use their embedded preview (fast); everything else is decoded, because
    // JPEGs often embed only a 160px EXIF thumbnail. Revisit if a RAW's preview is tiny.
    let mode = unsafe {
        if RAW.contains(&ext.as_str()) {
            kCGImageSourceCreateThumbnailFromImageIfAbsent
        } else {
            kCGImageSourceCreateThumbnailFromImageAlways
        }
    };
    let size = CFNumber::new_i64(max);
    let keys =
        unsafe { [mode, kCGImageSourceCreateThumbnailWithTransform, kCGImageSourceThumbnailMaxPixelSize] };
    let yes: &CFType = CFBoolean::new(true);
    let opts = Dict::from_slices(&keys, &[yes, yes, &size]);
    let image = unsafe { src.thumbnail_at_index(0, Some(opts.as_opaque())) }
        .ok_or_else(|| format!("can't make a thumbnail for {}", path.display()))?;

    let tmp = out.with_extension("tmp");
    let url = CFURL::from_file_path(&tmp).ok_or("bad path")?;
    let jpeg = CFString::from_static_str("public.jpeg");
    let dest =
        unsafe { CGImageDestination::with_url(&url, &jpeg, 1, None) }.ok_or("can't create thumbnail file")?;
    let quality = CFNumber::new_f64(0.8);
    let dkeys = unsafe { [kCGImageDestinationLossyCompressionQuality] };
    let dopts = Dict::from_slices(&dkeys, &[&quality]);
    unsafe { dest.add_image(&image, Some(dopts.as_opaque())) };
    if !unsafe { dest.finalize() } {
        return Err("can't write thumbnail".into());
    }
    std::fs::rename(&tmp, out).map_err(err)
}

#[cfg(test)]
mod tests {
    #[test]
    fn exif_dates() {
        assert_eq!(super::exif_date("2026:10:19 20:12:00").as_deref(), Some("2026-10-19T20:12:00"));
        assert_eq!(super::exif_date("0000:00:00 00:00:00"), None);
        assert_eq!(super::exif_date("garbage"), None);
    }

    /// The copy sent to Claude is drawn from pixels only: no EXIF, so no GPS, camera or date.
    #[test]
    fn small_copy_has_no_metadata() {
        let src = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/source/b.jpg");
        let orig = super::read(&src).unwrap();
        let (date, camera) = (orig.captured_at.expect("fixture has a date"), orig.camera.expect("fixture has a camera"));
        let dir = tempfile::tempdir().unwrap();
        let out = dir.path().join("small.jpg");
        super::thumbnail(&src, &out, 1024).unwrap();
        let i = super::read(&out).unwrap();
        assert_eq!((i.captured_at, i.camera, i.lens), (None, None, None));
        // ImageIO writes its own colour space and pixel size; nothing from the original survives.
        let bytes = std::fs::read(&out).unwrap();
        let has = |s: &str| bytes.windows(s.len()).any(|w| w == s.as_bytes());
        assert!(!has(&camera) && !has(&date[..10].replace('-', ":")), "original metadata left in the copy");
    }
}
