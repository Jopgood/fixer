//! EXIF and thumbnails through macOS ImageIO, using a RAW's embedded preview where it can.

use super::{Info, camera_name, exif_date, is_raw};
use crate::error::{Error, Result};
use objc2_core_foundation::{CFBoolean, CFDictionary, CFNumber, CFRetained, CFString, CFType, CFURL};
use objc2_core_graphics::CGImage;
use objc2_image_io::*;
use std::path::Path;

type Dict = CFDictionary<CFString, CFType>;

pub fn read(path: &Path) -> Result<Info> {
    let source = source(path)?;
    let props = unsafe { source.properties_at_index(0, None) }.ok_or_else(|| unreadable(path))?;
    let props: &Dict = unsafe { props.cast_unchecked() };
    let exif = unsafe { sub(props, kCGImagePropertyExifDictionary) };
    let tiff = unsafe { sub(props, kCGImagePropertyTIFFDictionary) };
    let exif_text = |key| exif.as_deref().and_then(|e| string(e, key));
    let tiff_text = |key| tiff.as_deref().and_then(|t| string(t, key));

    Ok(Info {
        width: int(props, unsafe { kCGImagePropertyPixelWidth }),
        height: int(props, unsafe { kCGImagePropertyPixelHeight }),
        captured_at: exif_text(unsafe { kCGImagePropertyExifDateTimeOriginal }).and_then(|d| exif_date(&d)),
        camera: camera_name(
            tiff_text(unsafe { kCGImagePropertyTIFFMake }),
            tiff_text(unsafe { kCGImagePropertyTIFFModel }),
        ),
        lens: exif_text(unsafe { kCGImagePropertyExifLensModel }),
    })
}

/// Write an orientation-corrected JPEG no larger than `max` px on its long edge. Only
/// pixels are written, so no metadata from the original (GPS, camera, date) survives.
pub fn thumbnail(path: &Path, out: &Path, max: i64) -> Result<()> {
    write_jpeg(path, out, Some(max))
}

/// As `thumbnail`, at the original's full size. A RAW is decoded rather than its embedded
/// preview used, since that is often smaller than the sensor.
pub fn full_size(path: &Path, out: &Path) -> Result<()> {
    write_jpeg(path, out, None)
}

/// The photo the right way up, no larger than `max` px on its long edge.
pub(super) fn decode(path: &Path, max: Option<i64>) -> Result<CFRetained<CGImage>> {
    let source = source(path)?;
    // RAWs use their embedded preview (fast); everything else is decoded, because
    // JPEGs often embed only a 160px EXIF thumbnail. Revisit if a RAW's preview is tiny.
    let mode = unsafe {
        if max.is_some() && is_raw(path) {
            kCGImageSourceCreateThumbnailFromImageIfAbsent
        } else {
            kCGImageSourceCreateThumbnailFromImageAlways
        }
    };
    let yes: &CFType = CFBoolean::new(true);
    let size = max.map(CFNumber::new_i64);
    let mut keys = unsafe { vec![mode, kCGImageSourceCreateThumbnailWithTransform] };
    let mut values: Vec<&CFType> = vec![yes, yes];
    // With no maximum, ImageIO makes the image at its own size.
    if let Some(size) = &size {
        keys.push(unsafe { kCGImageSourceThumbnailMaxPixelSize });
        values.push(size);
    }
    let options = Dict::from_slices(&keys, &values);
    unsafe { source.thumbnail_at_index(0, Some(options.as_opaque())) }
        .ok_or_else(|| Error::Media(format!("can't make a thumbnail for {}", path.display())))
}

fn write_jpeg(path: &Path, out: &Path, max: Option<i64>) -> Result<()> {
    let image = decode(path, max)?;

    // Written beside `out` and renamed, so a half-written thumbnail is never served.
    let tmp = out.with_extension("tmp");
    let url = CFURL::from_file_path(&tmp).ok_or_else(|| Error::Media("bad path".into()))?;
    let jpeg = CFString::from_static_str("public.jpeg");
    let destination = unsafe { CGImageDestination::with_url(&url, &jpeg, 1, None) }
        .ok_or_else(|| Error::Media("can't create thumbnail file".into()))?;
    // Higher for full size, where it is looked at up close.
    let quality = CFNumber::new_f64(if max.is_some() { 0.8 } else { 0.9 });
    let destination_keys = unsafe { [kCGImageDestinationLossyCompressionQuality] };
    let destination_options = Dict::from_slices(&destination_keys, &[&quality]);
    unsafe { destination.add_image(&image, Some(destination_options.as_opaque())) };
    if !unsafe { destination.finalize() } {
        return Err(Error::Media("can't write thumbnail".into()));
    }
    std::fs::rename(&tmp, out)?;
    Ok(())
}

fn source(path: &Path) -> Result<CFRetained<CGImageSource>> {
    let url = CFURL::from_file_path(path).ok_or_else(|| Error::Media("bad path".into()))?;
    unsafe { CGImageSource::with_url(&url, None) }.ok_or_else(|| unreadable(path))
}

fn unreadable(path: &Path) -> Error {
    Error::Media(format!("can't read {}", path.display()))
}

fn sub(dict: &Dict, key: &CFString) -> Option<CFRetained<Dict>> {
    let value = dict.get(key)?.downcast::<CFDictionary>().ok()?;
    Some(unsafe { CFRetained::cast_unchecked(value) })
}

fn string(dict: &Dict, key: &CFString) -> Option<String> {
    let text = dict.get(key)?.downcast::<CFString>().ok()?.to_string();
    let text = text.trim();
    (!text.is_empty()).then(|| text.to_string())
}

fn int(dict: &Dict, key: &CFString) -> Option<i64> {
    dict.get(key)?.downcast::<CFNumber>().ok()?.as_i64()
}

#[cfg(test)]
mod tests {
    /// The copy sent to Claude is drawn from pixels only: no EXIF, so no GPS, camera or date.
    #[test]
    fn small_copy_has_no_metadata() {
        let src = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/source/b.jpg");
        let orig = super::read(&src).unwrap();
        let (date, camera) =
            (orig.captured_at.expect("fixture has a date"), orig.camera.expect("fixture has a camera"));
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
