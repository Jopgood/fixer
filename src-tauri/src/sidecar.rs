//! XMP sidecars (`DSC_4812.ARW.xmp`): the source of truth for a photo's metadata.
//! Rating, title and tags use the standard fields other apps read (`xmp:Rating`,
//! `dc:title`, `dc:subject`, `lr:hierarchicalSubject`); the rest is in Fixer's own
//! namespace. Anything else in the file (Lightroom, darktable, …) is kept as it is.

use crate::{Res, err};
use std::fs;
use std::path::{Path, PathBuf};
use xmp_toolkit::{ToStringOptions, XmpMeta, XmpValue, xmp_ns};

pub const NS: &str = "https://ns.fixer.photos/1.0/";
const LR: &str = "http://ns.adobe.com/lightroom/1.0/";

#[derive(Debug, Clone, Default, PartialEq)]
pub struct Sidecar {
    /// `blake3:<hex>` of the original file.
    pub hash: String,
    pub original_filename: String,
    pub imported_at: String,
    pub favorite: bool,
    /// Film only: the roll this frame belongs to (`.fixer/rolls/<id>.json`).
    pub roll_id: String,
    pub frame_number: Option<u32>,
    /// Per-frame overrides; empty means "inherit" (from the roll, or EXIF for digital).
    pub shot_date: String,
    pub camera: String,
    pub lens: String,
    /// `xmp:Rating`: 0 none, 1–5 stars. Other apps may write -1 (rejected); kept as is.
    pub rating: i32,
    /// Display name (`dc:title`). The file itself is never renamed.
    pub title: String,
    /// `Places|Boston` style paths; a plain tag has no `|`.
    pub tags: Vec<String>,
    /// Ids of the collections this photo is in (`.fixer/collections/<id>.json`).
    pub collections: Vec<String>,
    /// `dc:description`, the caption other apps show.
    pub caption: String,
    /// AI suggestions (`fixer:Suggestions`). Nothing here is a fact until accepted;
    /// rejected ones stay so they aren't suggested again.
    pub suggestions: Vec<Suggestion>,
}

#[derive(Debug, Clone, Default, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Suggestion {
    /// `tag`, `caption` or `place`.
    pub kind: String,
    pub value: String,
    pub confidence: f64,
    /// `suggested`, `accepted` or `rejected`.
    pub status: String,
    pub model: String,
    pub created: String,
}

impl Sidecar {
    /// Accept the waiting suggestions `pick` matches: tags and places become ordinary
    /// tags (`Places|…`), a caption fills `dc:description`.
    pub fn accept(&mut self, pick: impl Fn(&Suggestion) -> bool) {
        for s in self.suggestions.iter_mut().filter(|s| s.status == "suggested" && pick(s)) {
            match s.kind.as_str() {
                "caption" => self.caption = s.value.clone(),
                kind => {
                    let t = if kind == "place" { format!("Places|{}", s.value) } else { s.value.clone() };
                    if !self.tags.contains(&t) {
                        self.tags.push(t);
                    }
                }
            }
            s.status = "accepted".into();
        }
    }

    pub fn reject(&mut self, pick: impl Fn(&Suggestion) -> bool) {
        for s in self.suggestions.iter_mut().filter(|s| s.status == "suggested" && pick(s)) {
            s.status = "rejected".into();
        }
    }

    pub fn pending(&self) -> impl Iterator<Item = &Suggestion> {
        self.suggestions.iter().filter(|s| s.status == "suggested")
    }
}

const SUGGESTION_FIELDS: [&str; 6] = ["Kind", "Value", "Confidence", "Status", "Model", "Created"];

fn read_suggestions(meta: &XmpMeta) -> Vec<Suggestion> {
    (1..=meta.array_len(NS, "Suggestions") as i32)
        .filter_map(|i| {
            let path = XmpMeta::compose_array_item_path(NS, "Suggestions", i).ok()?;
            let f = |name| meta.struct_field(NS, &path, NS, name).map(|v| v.value).unwrap_or_default();
            Some(Suggestion {
                kind: f("Kind"),
                value: f("Value"),
                confidence: f("Confidence").parse().unwrap_or(0.0),
                status: f("Status"),
                model: f("Model"),
                created: f("Created"),
            })
        })
        .collect()
}

fn write_suggestions(meta: &mut XmpMeta, list: &[Suggestion]) -> Res<()> {
    meta.delete_property(NS, "Suggestions").map_err(err)?;
    for (i, s) in list.iter().enumerate() {
        meta.append_array_item(NS, &XmpValue::from("Suggestions").set_is_ordered(true), &XmpValue::from("").set_is_struct(true))
            .map_err(err)?;
        let path = XmpMeta::compose_array_item_path(NS, "Suggestions", i as i32 + 1).map_err(err)?;
        let conf = format!("{:.2}", s.confidence);
        let values = [&s.kind, &s.value, &conf, &s.status, &s.model, &s.created];
        for (name, v) in SUGGESTION_FIELDS.iter().zip(values) {
            meta.set_struct_field(NS, &path, NS, name, &v.as_str().into()).map_err(err)?;
        }
    }
    Ok(())
}

pub fn path_for(photo: &Path) -> PathBuf {
    let mut name = photo.file_name().unwrap().to_os_string();
    name.push(".xmp");
    photo.with_file_name(name)
}

fn load(path: &Path) -> Res<Option<XmpMeta>> {
    XmpMeta::register_namespace(NS, "fixer").map_err(err)?;
    XmpMeta::register_namespace(LR, "lr").map_err(err)?;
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
        roll_id: s("RollID"),
        frame_number: meta.property_i32(NS, "FrameNumber").and_then(|v| u32::try_from(v.value).ok()),
        shot_date: s("ShotDate"),
        camera: s("Camera"),
        lens: s("Lens"),
        rating: meta.property_i32(xmp_ns::XMP, "Rating").map_or(0, |v| v.value),
        title: meta.localized_text(xmp_ns::DC, "title", None, "x-default").map(|(v, _)| v.value).unwrap_or_default(),
        tags: read_tags(&meta),
        collections: meta.property_array(NS, "Collections").map(|v| v.value).collect(),
        caption: meta.localized_text(xmp_ns::DC, "description", None, "x-default").map(|(v, _)| v.value).unwrap_or_default(),
        suggestions: read_suggestions(&meta),
    }))
}

/// Hierarchical keywords first; then any flat `dc:subject` keyword that isn't part of one.
fn read_tags(meta: &XmpMeta) -> Vec<String> {
    let mut tags: Vec<String> = meta.property_array(LR, "hierarchicalSubject").map(|v| v.value).collect();
    for s in meta.property_array(xmp_ns::DC, "subject") {
        let known = tags.iter().any(|t| t.split('|').any(|p| p == s.value));
        if !known && !s.value.is_empty() {
            tags.push(s.value);
        }
    }
    tags
}

/// The sidecar, or a fresh one for a photo added outside Fixer (nothing is written).
pub fn read_or_new(photo: &Path) -> Res<Sidecar> {
    Ok(match read(photo)? {
        Some(sc) => sc,
        None => Sidecar {
            hash: crate::import::hash_file(photo)?,
            original_filename: photo.file_name().unwrap().to_string_lossy().into_owned(),
            ..Default::default()
        },
    })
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
    // Optional fields are left out of the file entirely when empty.
    for (name, v) in
        [("RollID", &sc.roll_id), ("ShotDate", &sc.shot_date), ("Camera", &sc.camera), ("Lens", &sc.lens)]
    {
        if v.is_empty() {
            meta.delete_property(NS, name).map_err(err)?;
        } else {
            set(&mut meta, name, v)?;
        }
    }
    match sc.frame_number {
        Some(n) => meta.set_property_i32(NS, "FrameNumber", &XmpValue::new(n as i32)).map_err(err)?,
        None => meta.delete_property(NS, "FrameNumber").map_err(err)?,
    }
    match sc.rating {
        0 => meta.delete_property(xmp_ns::XMP, "Rating").map_err(err)?,
        n => meta.set_property_i32(xmp_ns::XMP, "Rating", &XmpValue::new(n)).map_err(err)?,
    }
    meta.delete_property(xmp_ns::DC, "title").map_err(err)?;
    if !sc.title.is_empty() {
        meta.set_localized_text(xmp_ns::DC, "title", None, "x-default", &sc.title).map_err(err)?;
    }
    meta.delete_property(xmp_ns::DC, "description").map_err(err)?;
    if !sc.caption.is_empty() {
        meta.set_localized_text(xmp_ns::DC, "description", None, "x-default", &sc.caption).map_err(err)?;
    }
    write_suggestions(&mut meta, &sc.suggestions)?;
    meta.delete_property(NS, "Collections").map_err(err)?;
    for c in &sc.collections {
        meta.append_array_item(NS, &XmpValue::from("Collections").set_is_array(true), &c.as_str().into())
            .map_err(err)?;
    }
    // Full paths go in lr:hierarchicalSubject, leaf names in dc:subject (what most apps search).
    meta.delete_property(LR, "hierarchicalSubject").map_err(err)?;
    meta.delete_property(xmp_ns::DC, "subject").map_err(err)?;
    let mut leaves: Vec<&str> = Vec::new();
    for t in &sc.tags {
        meta.append_array_item(LR, &XmpValue::from("hierarchicalSubject").set_is_array(true), &t.as_str().into())
            .map_err(err)?;
        let leaf = t.rsplit('|').next().unwrap_or(t);
        if !leaves.contains(&leaf) {
            leaves.push(leaf);
            meta.append_array_item(xmp_ns::DC, &XmpValue::from("subject").set_is_array(true), &leaf.into())
                .map_err(err)?;
        }
    }
    let xml = meta.to_string_with_options(ToStringOptions::default()).map_err(err)?;
    crate::vault::write_atomic(&path, xml.as_bytes())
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
<rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmp:CreatorTool="darktable"/></rdf:RDF></x:xmpmeta>"#,
        )
        .unwrap();

        let mut sc = Sidecar {
            hash: "blake3:abc".into(),
            original_filename: "DSC_4812.ARW".into(),
            imported_at: "2026-12-16T14:02:11Z".into(),
            favorite: true,
            ..Default::default()
        };
        write(&photo, &sc).unwrap();
        assert_eq!(read(&photo).unwrap(), Some(sc.clone()));

        sc.favorite = false;
        write(&photo, &sc).unwrap();
        assert_eq!(read(&photo).unwrap(), Some(sc.clone()));

        // Film fields round-trip, and clearing them removes them from the file.
        sc.roll_id = "7f3c".into();
        sc.frame_number = Some(12);
        sc.shot_date = "2026-08-14".into();
        sc.lens = "Nikkor 105mm f/2.5".into();
        write(&photo, &sc).unwrap();
        assert_eq!(read(&photo).unwrap(), Some(sc.clone()));
        sc.roll_id.clear();
        sc.frame_number = None;
        sc.shot_date.clear();
        sc.lens.clear();
        write(&photo, &sc).unwrap();
        assert_eq!(read(&photo).unwrap(), Some(sc));

        let xml = fs::read_to_string(path_for(&photo)).unwrap();
        assert!(xml.contains("darktable"), "{xml}");
        assert!(!xml.contains("RollID") && !xml.contains("FrameNumber"), "{xml}");
        assert!(!dir.path().join(".DSC_4812.ARW.xmp.fixer-tmp").exists());
    }

    #[test]
    fn rating_title_tags_use_standard_fields() {
        let dir = tempfile::tempdir().unwrap();
        let photo = dir.path().join("IMG_0001.JPG");
        fs::write(&photo, b"jpg").unwrap();
        let mut sc = Sidecar {
            hash: "blake3:abc".into(),
            rating: 4,
            title: "Press night, curtain call".into(),
            tags: vec!["night".into(), "Places|Boston".into(), "People|Ana".into()],
            collections: vec!["7f3c".into(), "a1b2".into()],
            ..Default::default()
        };
        write(&photo, &sc).unwrap();
        assert_eq!(read(&photo).unwrap(), Some(sc.clone()));
        let xml = fs::read_to_string(path_for(&photo)).unwrap();
        for s in ["xmp:Rating", "dc:title", "x-default", "dc:subject", "lr:hierarchicalSubject", ">Boston<", ">Places|Boston<"] {
            assert!(xml.contains(s), "{s} missing in {xml}");
        }

        // Renaming changes only the title; the file keeps its name.
        sc.title = "Curtain call".into();
        write(&photo, &sc).unwrap();
        assert_eq!(read(&photo).unwrap().unwrap().title, "Curtain call");
        assert!(photo.exists());

        // Clearing removes them.
        sc.rating = 0;
        sc.title.clear();
        sc.tags.clear();
        sc.collections.clear();
        write(&photo, &sc).unwrap();
        let xml = fs::read_to_string(path_for(&photo)).unwrap();
        assert!(!xml.contains("Rating") && !xml.contains("dc:title") && !xml.contains("subject") && !xml.contains("Collections"), "{xml}");
    }

    #[test]
    fn reads_keywords_written_by_other_apps() {
        let dir = tempfile::tempdir().unwrap();
        let photo = dir.path().join("DSC_0001.NEF");
        fs::write(&photo, b"raw").unwrap();
        fs::write(
            path_for(&photo),
            r#"<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/"
 xmlns:lr="http://ns.adobe.com/lightroom/1.0/" xmp:Rating="-1">
<dc:subject><rdf:Bag><rdf:li>Places</rdf:li><rdf:li>Boston</rdf:li><rdf:li>dusk</rdf:li></rdf:Bag></dc:subject>
<lr:hierarchicalSubject><rdf:Bag><rdf:li>Places|Boston</rdf:li></rdf:Bag></lr:hierarchicalSubject>
</rdf:Description></rdf:RDF></x:xmpmeta>"#,
        )
        .unwrap();
        let sc = read(&photo).unwrap().unwrap();
        assert_eq!(sc.tags, vec!["Places|Boston", "dusk"]);
        assert_eq!(sc.rating, -1); // a reject from another app is kept, not turned into 0
    }

    #[test]
    fn suggestions_round_trip_accept_and_reject() {
        let dir = tempfile::tempdir().unwrap();
        let photo = dir.path().join("F01.jpg");
        fs::write(&photo, b"jpg").unwrap();
        let s = |kind: &str, value: &str| Suggestion {
            kind: kind.into(),
            value: value.into(),
            confidence: 0.8,
            status: "suggested".into(),
            model: "claude-opus-5-5".into(),
            created: "2026-12-17T10:00:00Z".into(),
        };
        let mut sc = Sidecar {
            hash: "blake3:abc".into(),
            tags: vec!["night".into()],
            suggestions: vec![s("tag", "dusk"), s("tag", "cobblestones"), s("place", "Beacon Hill"), s("caption", "Wet street at dusk")],
            ..Default::default()
        };
        write(&photo, &sc).unwrap();
        assert_eq!(read(&photo).unwrap(), Some(sc.clone()));
        // Suggestions are not tags until accepted.
        let xml = fs::read_to_string(path_for(&photo)).unwrap();
        assert!(!xml.contains("<rdf:li>dusk</rdf:li>"), "{xml}");

        sc.accept(|s| s.value == "dusk" || s.kind != "tag");
        sc.reject(|s| s.value == "cobblestones");
        write(&photo, &sc).unwrap();
        let back = read(&photo).unwrap().unwrap();
        assert_eq!(back.tags, vec!["night", "dusk", "Places|Beacon Hill"]);
        assert_eq!(back.caption, "Wet street at dusk");
        let status: Vec<_> = back.suggestions.iter().map(|s| s.status.as_str()).collect();
        assert_eq!(status, ["accepted", "rejected", "accepted", "accepted"]);
        assert_eq!(back.pending().count(), 0);
        let xml = fs::read_to_string(path_for(&photo)).unwrap();
        assert!(xml.contains("dc:description") && xml.contains("<rdf:li>dusk</rdf:li>"), "{xml}");
    }
}
