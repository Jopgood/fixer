//! XMP sidecars (`DSC_4812.ARW.xmp`): the source of truth for a photo's metadata.
//! Fixer only touches properties in its own namespace; anything else in the file
//! (written by Lightroom, darktable, …) is kept as it is.

use crate::{Res, err};
use std::fs;
use std::path::{Path, PathBuf};
use xmp_toolkit::{ToStringOptions, XmpMeta, XmpValue};

pub const NS: &str = "https://ns.fixer.photos/1.0/";

#[derive(Debug, Clone, Default, PartialEq)]
pub struct Sidecar {
    /// `blake3:<hex>` of the original file.
    pub hash: String,
    pub original_filename: String,
    pub imported_at: String,
    pub favorite: bool,
}

pub fn path_for(photo: &Path) -> PathBuf {
    let mut name = photo.file_name().unwrap().to_os_string();
    name.push(".xmp");
    photo.with_file_name(name)
}

fn load(path: &Path) -> Res<Option<XmpMeta>> {
    XmpMeta::register_namespace(NS, "fixer").map_err(err)?;
    match fs::read_to_string(path) {
        Ok(s) => s.parse::<XmpMeta>().map(Some).map_err(|e| format!("{}: {e}", path.display())),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(err(e)),
    }
}

/// `None` if the photo has no sidecar.
pub fn read(photo: &Path) -> Res<Option<Sidecar>> {
    let Some(meta) = load(&path_for(photo))? else { return Ok(None) };
    let s = |name| meta.property(NS, name).map(|v| v.value).unwrap_or_default();
    Ok(Some(Sidecar {
        hash: s("ContentHash"),
        original_filename: s("OriginalFilename"),
        imported_at: s("ImportedAt"),
        favorite: meta.property_bool(NS, "Favorite").is_some_and(|v| v.value),
    }))
}

pub fn write(photo: &Path, sc: &Sidecar) -> Res<()> {
    let path = path_for(photo);
    let mut meta = match load(&path)? {
        Some(m) => m,
        None => XmpMeta::new().map_err(err)?,
    };
    let set = |meta: &mut XmpMeta, name: &str, v: &str| {
        meta.set_property(NS, name, &XmpValue::from(v)).map_err(err)
    };
    set(&mut meta, "SchemaVersion", "1")?;
    set(&mut meta, "ContentHash", &sc.hash)?;
    set(&mut meta, "OriginalFilename", &sc.original_filename)?;
    set(&mut meta, "ImportedAt", &sc.imported_at)?;
    meta.set_property_bool(NS, "Favorite", &XmpValue::new(sc.favorite)).map_err(err)?;
    let xml = meta.to_string_with_options(ToStringOptions::default()).map_err(err)?;

    // Write beside it then swap in, so a crash never leaves a half-written sidecar.
    let tmp = path.with_file_name(format!(".{}.fixer-tmp", path.file_name().unwrap().to_string_lossy()));
    fs::write(&tmp, xml).map_err(err)?;
    fs::rename(&tmp, &path).map_err(err)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trip_and_keeps_foreign_fields() {
        let dir = tempfile::tempdir().unwrap();
        let photo = dir.path().join("DSC_4812.ARW");
        fs::write(&photo, b"raw").unwrap();
        assert_eq!(path_for(&photo), dir.path().join("DSC_4812.ARW.xmp"));
        assert_eq!(read(&photo).unwrap(), None);

        // Another app already wrote a sidecar with its own data.
        fs::write(
            path_for(&photo),
            r#"<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmp:Rating="4"/></rdf:RDF></x:xmpmeta>"#,
        )
        .unwrap();

        let mut sc = Sidecar {
            hash: "blake3:abc".into(),
            original_filename: "DSC_4812.ARW".into(),
            imported_at: "2026-12-16T14:02:11Z".into(),
            favorite: true,
        };
        write(&photo, &sc).unwrap();
        assert_eq!(read(&photo).unwrap(), Some(sc.clone()));

        sc.favorite = false;
        write(&photo, &sc).unwrap();
        assert_eq!(read(&photo).unwrap(), Some(sc));

        let xml = fs::read_to_string(path_for(&photo)).unwrap();
        assert!(xml.contains("xmp:Rating=\"4\"") || xml.contains("<xmp:Rating>4</xmp:Rating>"), "{xml}");
        assert!(!dir.path().join(".DSC_4812.ARW.xmp.fixer-tmp").exists());
    }
}
