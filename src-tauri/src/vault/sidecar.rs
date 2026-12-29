//! XMP sidecars (`DSC_4812.ARW.xmp`): the source of truth for a photo's metadata.
//! Rating, title, caption and tags use the standard fields other apps read
//! (`xmp:Rating`, `dc:title`, `dc:description`, `dc:subject`, `lr:hierarchicalSubject`);
//! the rest is in Fixer's own namespace. Anything else in the file (Lightroom,
//! darktable, …) is kept as it is.

use crate::content_hash;
use crate::error::{Error, Result};
use crate::media::Info;
use crate::tags;
use crate::vault::files;
use crate::vault::review::Review;
use crate::vault::suggestion::Suggestion;
use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::time::SystemTime;
use xmp_toolkit::{ToStringOptions, XmpMeta, XmpValue, xmp_ns};

/// Fixer's XMP namespace, prefix `fixer`.
pub const NS: &str = "https://ns.fixer.photos/1.0/";
const LIGHTROOM: &str = "http://ns.adobe.com/lightroom/1.0/";

#[derive(Debug, Clone, Default, PartialEq)]
pub struct Sidecar {
    /// `blake3:<hex>` of the original file.
    pub hash: String,
    pub original_filename: String,
    pub imported_at: String,
    pub favorite: bool,
    /// When it was put in Recently Deleted; empty for a photo in the library.
    pub deleted_at: String,
    pub review: Option<Review>,
    /// When that was last decided.
    pub reviewed_at: String,
    /// The roll this photo was on in an older vault (`.fixer/rolls/<id>.json`).
    pub roll_id: String,
    /// What that roll said is in this sidecar now.
    pub roll_converted: bool,
    /// The film it was shot on; empty for a digital photo.
    pub stock: String,
    /// What a person set; empty means what the file's EXIF says.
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
    pub suggestions: Vec<Suggestion>,
    /// Set once a linked photo has been read, so its details are known without the original.
    pub linked_file: Option<LinkedFile>,
}

/// What a linked photo's file was when it was last read.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct LinkedFile {
    /// `linked::file_stamp`; a different one means read it again.
    pub stamp: String,
    pub info: Info,
}

/// `DSC_4812.ARW` → `DSC_4812.ARW.xmp`: the full name, so `DSC_4812.JPG` gets its own.
pub fn path_for(photo: &Path) -> PathBuf {
    let mut name = photo.file_name().unwrap_or_default().to_os_string();
    name.push(".xmp");
    photo.with_file_name(name)
}

pub fn read(photo: &Path) -> Result<Option<Sidecar>> {
    read_file(&path_for(photo))
}

/// A sidecar under any name, such as a version iCloud kept.
pub fn read_file(xmp: &Path) -> Result<Option<Sidecar>> {
    let Some(meta) = load(xmp)? else { return Ok(None) };
    let text = |name| meta.property(NS, name).map(|v| v.value).unwrap_or_default();
    let localized = |name| {
        meta.localized_text(xmp_ns::DC, name, None, "x-default").map(|(v, _)| v.value).unwrap_or_default()
    };
    Ok(Some(Sidecar {
        hash: text("ContentHash"),
        original_filename: text("OriginalFilename"),
        imported_at: text("ImportedAt"),
        favorite: meta.property_bool(NS, "Favorite").is_some_and(|v| v.value),
        deleted_at: text("DeletedAt"),
        review: meta.property(NS, "Review").map(|v| v.value.into()),
        reviewed_at: text("ReviewedAt"),
        roll_id: text("RollID"),
        roll_converted: meta.property_bool(NS, "RollConverted").is_some_and(|v| v.value),
        stock: text("Stock"),
        shot_date: text("ShotDate"),
        camera: text("Camera"),
        lens: text("Lens"),
        rating: meta.property_i32(xmp_ns::XMP, "Rating").map_or(0, |v| v.value),
        title: localized("title"),
        tags: read_tags(&meta),
        collections: meta.property_array(NS, "Collections").map(|v| v.value).collect(),
        caption: localized("description"),
        suggestions: read_suggestions(&meta),
        linked_file: read_linked_file(&meta),
    }))
}

/// The sidecar, or a fresh one for a photo added outside Fixer. Nothing is written.
pub fn read_or_new(photo: &Path) -> Result<Sidecar> {
    match read(photo)? {
        Some(sidecar) => Ok(sidecar),
        None => Ok(Sidecar {
            hash: content_hash::of_file(photo)?,
            original_filename: photo.file_name().unwrap_or_default().to_string_lossy().into_owned(),
            ..Default::default()
        }),
    }
}

impl Sidecar {
    /// On film, the date, camera and lens in the file are the scanner's.
    pub fn on_film(&self) -> bool {
        !self.stock.is_empty() || !self.roll_id.is_empty()
    }

    /// Fold in a conflict copy of this sidecar. Lists are joined and a favourite from either
    /// is kept; single values, and a suggestion's status, come from the file changed last.
    /// Known gap: a tag one Mac removed comes back if the other still had it. Fixing that
    /// needs an edit log.
    pub fn merge(&mut self, theirs: Sidecar, theirs_newer: bool) {
        let join = |ours: &mut Vec<String>, theirs: Vec<String>| {
            for item in theirs {
                if !ours.contains(&item) {
                    ours.push(item);
                }
            }
        };
        join(&mut self.tags, theirs.tags);
        join(&mut self.collections, theirs.collections);
        for suggestion in theirs.suggestions {
            match self
                .suggestions
                .iter_mut()
                .find(|s| s.kind == suggestion.kind && s.value == suggestion.value)
            {
                Some(ours) if theirs_newer => *ours = suggestion,
                Some(_) => {}
                None => self.suggestions.push(suggestion),
            }
        }
        self.favorite |= theirs.favorite;
        if theirs.linked_file.is_some() && (theirs_newer || self.linked_file.is_none()) {
            self.linked_file = theirs.linked_file;
            self.hash = theirs.hash;
        }
        if theirs_newer {
            self.deleted_at = theirs.deleted_at;
            self.review = theirs.review;
            self.reviewed_at = theirs.reviewed_at;
            self.roll_id = theirs.roll_id;
            self.roll_converted = theirs.roll_converted;
            self.stock = theirs.stock;
            self.shot_date = theirs.shot_date;
            self.camera = theirs.camera;
            self.lens = theirs.lens;
            self.rating = theirs.rating;
            self.title = theirs.title;
            self.caption = theirs.caption;
        }
    }
}

/// Write `sidecar` into the photo's XMP file, keeping every field Fixer doesn't own.
pub fn write(photo: &Path, sidecar: &Sidecar) -> Result<()> {
    write_as_of(photo, sidecar, None)
}

pub fn write_as_of(photo: &Path, sidecar: &Sidecar, changed: Option<SystemTime>) -> Result<()> {
    let path = path_for(photo);
    let mut meta = match load(&path)? {
        Some(meta) => meta,
        None => XmpMeta::new()?,
    };
    write_fields(&mut meta, sidecar)?;
    write_tags(&mut meta, &sidecar.tags)?;
    write_suggestions(&mut meta, &sidecar.suggestions)?;
    let xml = meta.to_string_with_options(ToStringOptions::default())?;
    files::write_atomic_as_of(&path, xml.as_bytes(), changed)
}

fn load(path: &Path) -> Result<Option<XmpMeta>> {
    XmpMeta::register_namespace(NS, "fixer")?;
    XmpMeta::register_namespace(LIGHTROOM, "lr")?;
    match fs::read_to_string(path) {
        Ok(xml) => {
            xml.parse().map(Some).map_err(|source| Error::Sidecar { path: path.to_path_buf(), source })
        }
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.into()),
    }
}

fn write_fields(meta: &mut XmpMeta, sidecar: &Sidecar) -> Result<()> {
    let text = |meta: &mut XmpMeta, name: &str, value: &str| meta.set_property(NS, name, &value.into());
    text(meta, "SchemaVersion", "1")?;
    text(meta, "ContentHash", &sidecar.hash)?;
    text(meta, "OriginalFilename", &sidecar.original_filename)?;
    text(meta, "ImportedAt", &sidecar.imported_at)?;
    meta.set_property_bool(NS, "Favorite", &XmpValue::new(sidecar.favorite))?;

    let review = sidecar.review.clone().map(String::from).unwrap_or_default();
    let LinkedFile { stamp, info } = sidecar.linked_file.clone().unwrap_or_default();
    let number = |value: Option<i64>| value.map(|value| value.to_string()).unwrap_or_default();
    let (width, height) = (number(info.width), number(info.height));
    let [captured_at, camera, lens] =
        [info.captured_at, info.camera, info.lens].map(Option::unwrap_or_default);
    // Optional fields are left out of the file entirely when empty.
    let optional = [
        ("DeletedAt", &sidecar.deleted_at),
        ("Review", &review),
        ("ReviewedAt", &sidecar.reviewed_at),
        ("RollID", &sidecar.roll_id),
        ("Stock", &sidecar.stock),
        ("ShotDate", &sidecar.shot_date),
        ("Camera", &sidecar.camera),
        ("Lens", &sidecar.lens),
        ("FileStamp", &stamp),
        ("FileWidth", &width),
        ("FileHeight", &height),
        ("FileCapturedAt", &captured_at),
        ("FileCamera", &camera),
        ("FileLens", &lens),
    ];
    for (name, value) in optional {
        if value.is_empty() {
            meta.delete_property(NS, name)?;
        } else {
            text(meta, name, value)?;
        }
    }
    match sidecar.roll_converted {
        true => meta.set_property_bool(NS, "RollConverted", &XmpValue::new(true))?,
        false => meta.delete_property(NS, "RollConverted")?,
    }
    match sidecar.rating {
        0 => meta.delete_property(xmp_ns::XMP, "Rating")?,
        stars => meta.set_property_i32(xmp_ns::XMP, "Rating", &XmpValue::new(stars))?,
    }
    for (name, value) in [("title", &sidecar.title), ("description", &sidecar.caption)] {
        meta.delete_property(xmp_ns::DC, name)?;
        if !value.is_empty() {
            meta.set_localized_text(xmp_ns::DC, name, None, "x-default", value)?;
        }
    }
    meta.delete_property(NS, "Collections")?;
    for id in &sidecar.collections {
        meta.append_array_item(NS, &XmpValue::from("Collections").set_is_array(true), &id.as_str().into())?;
    }
    Ok(())
}

fn read_linked_file(meta: &XmpMeta) -> Option<LinkedFile> {
    let text = |name| meta.property(NS, name).map(|v| v.value);
    let number = |name| text(name)?.parse().ok();
    Some(LinkedFile {
        stamp: text("FileStamp")?,
        info: Info {
            width: number("FileWidth"),
            height: number("FileHeight"),
            captured_at: text("FileCapturedAt"),
            camera: text("FileCamera"),
            lens: text("FileLens"),
        },
    })
}

/// Hierarchical keywords first; then any flat `dc:subject` keyword that isn't part of one.
fn read_tags(meta: &XmpMeta) -> Vec<String> {
    let mut tags: Vec<String> =
        meta.property_array(LIGHTROOM, "hierarchicalSubject").map(|v| v.value).collect();
    for keyword in meta.property_array(xmp_ns::DC, "subject").map(|v| v.value) {
        let known = tags.iter().any(|tag| tag.split('|').any(|level| level == keyword));
        if !known && !keyword.is_empty() {
            tags.push(keyword);
        }
    }
    tags
}

/// Full paths go in `lr:hierarchicalSubject`, leaf names in `dc:subject` (what most apps search).
fn write_tags(meta: &mut XmpMeta, all: &[String]) -> Result<()> {
    meta.delete_property(LIGHTROOM, "hierarchicalSubject")?;
    meta.delete_property(xmp_ns::DC, "subject")?;
    let mut leaves: Vec<&str> = Vec::new();
    for tag in all {
        meta.append_array_item(
            LIGHTROOM,
            &XmpValue::from("hierarchicalSubject").set_is_array(true),
            &tag.as_str().into(),
        )?;
        let leaf = tags::leaf(tag);
        if !leaves.contains(&leaf) {
            leaves.push(leaf);
            meta.append_array_item(xmp_ns::DC, &XmpValue::from("subject").set_is_array(true), &leaf.into())?;
        }
    }
    Ok(())
}

const SUGGESTION_FIELDS: [&str; 6] = ["Kind", "Value", "Confidence", "Status", "Model", "Created"];

fn read_suggestions(meta: &XmpMeta) -> Vec<Suggestion> {
    (1..=meta.array_len(NS, "Suggestions") as i32)
        .filter_map(|i| {
            let item = XmpMeta::compose_array_item_path(NS, "Suggestions", i).ok()?;
            let field = |name| meta.struct_field(NS, &item, NS, name).map(|v| v.value).unwrap_or_default();
            Some(Suggestion {
                kind: field("Kind").into(),
                value: field("Value"),
                confidence: field("Confidence").parse().unwrap_or(0.0),
                status: field("Status").into(),
                model: field("Model"),
                created: field("Created"),
            })
        })
        .collect()
}

fn write_suggestions(meta: &mut XmpMeta, list: &[Suggestion]) -> Result<()> {
    meta.delete_property(NS, "Suggestions")?;
    for (i, suggestion) in list.iter().enumerate() {
        let array = XmpValue::from("Suggestions").set_is_ordered(true);
        meta.append_array_item(NS, &array, &XmpValue::from("").set_is_struct(true))?;
        let item = XmpMeta::compose_array_item_path(NS, "Suggestions", i as i32 + 1)?;
        let confidence = format!("{:.2}", suggestion.confidence);
        let values = [
            suggestion.kind.as_str(),
            &suggestion.value,
            &confidence,
            suggestion.status.as_str(),
            &suggestion.model,
            &suggestion.created,
        ];
        for (name, value) in SUGGESTION_FIELDS.iter().zip(values) {
            meta.set_struct_field(NS, &item, NS, name, &value.into())?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vault::suggestion::{Status, SuggestionKind};

    #[test]
    fn what_a_linked_file_says_survives_a_round_trip_and_a_merge() {
        let tmp = tempfile::tempdir().unwrap();
        let photo = tmp.path().join("a.jpg");
        let info = Info { width: Some(6000), camera: Some("Nikon Z6".into()), ..Default::default() };
        let read = Sidecar {
            hash: "blake3:aa".into(),
            linked_file: Some(LinkedFile { stamp: "10:20".into(), info }),
            ..Default::default()
        };
        write(&photo, &read).unwrap();
        assert_eq!(super::read(&photo).unwrap().unwrap().linked_file, read.linked_file);

        let mut unread = Sidecar { hash: "unread:bb".into(), ..Default::default() };
        unread.merge(read.clone(), false);
        assert_eq!((unread.hash, unread.linked_file), (read.hash, read.linked_file));
    }

    #[test]
    fn merging_a_conflict_copy() {
        let tag = |value: &str, status| Suggestion { value: value.into(), status, ..Default::default() };
        let mut ours = Sidecar {
            tags: vec!["Night".into()],
            rating: 2,
            suggestions: vec![tag("Stage", Status::Suggested)],
            ..Default::default()
        };
        let theirs = Sidecar {
            tags: vec!["Night".into(), "Crowd".into()],
            favorite: true,
            rating: 5,
            review: Some(Review::Reviewed),
            reviewed_at: "2026-08-15T09:00:00Z".into(),
            suggestions: vec![tag("Stage", Status::Accepted), tag("Lights", Status::Suggested)],
            ..Default::default()
        };
        let mut older = ours.clone();
        older.merge(theirs.clone(), false);
        assert_eq!((older.rating, older.suggestions[0].status.clone()), (2, Status::Suggested));

        ours.merge(theirs, true);
        assert_eq!(ours.tags, ["Night", "Crowd"]);
        assert!(ours.favorite);
        assert_eq!((ours.rating, ours.review.clone()), (5, Some(Review::Reviewed)));
        assert_eq!(ours.reviewed_at, "2026-08-15T09:00:00Z");
        assert_eq!(ours.suggestions, [tag("Stage", Status::Accepted), tag("Lights", Status::Suggested)]);
    }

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

        // Optional fields round-trip, and clearing them removes them from the file.
        sc.roll_id = "7f3c".into();
        sc.roll_converted = true;
        sc.stock = "Kodak Portra 400".into();
        sc.shot_date = "2026-08-14".into();
        sc.lens = "Nikkor 105mm f/2.5".into();
        sc.review = Some(Review::Other("by a newer Fixer".into()));
        sc.reviewed_at = "2026-08-15T09:00:00Z".into();
        write(&photo, &sc).unwrap();
        assert_eq!(read(&photo).unwrap(), Some(sc.clone()));
        sc.roll_id.clear();
        sc.roll_converted = false;
        sc.stock.clear();
        sc.shot_date.clear();
        sc.lens.clear();
        sc.review = None;
        sc.reviewed_at.clear();
        write(&photo, &sc).unwrap();
        assert_eq!(read(&photo).unwrap(), Some(sc));

        let xml = fs::read_to_string(path_for(&photo)).unwrap();
        assert!(xml.contains("darktable"), "{xml}");
        assert!(!["Roll", "Stock", "Review"].iter().any(|name| xml.contains(name)), "{xml}");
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
        for s in [
            "xmp:Rating",
            "dc:title",
            "x-default",
            "dc:subject",
            "lr:hierarchicalSubject",
            ">Boston<",
            ">Places|Boston<",
        ] {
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
        assert!(
            !xml.contains("Rating")
                && !xml.contains("dc:title")
                && !xml.contains("subject")
                && !xml.contains("Collections"),
            "{xml}"
        );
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
            kind: kind.to_string().into(),
            value: value.into(),
            confidence: 0.8,
            status: Status::Suggested,
            model: "claude-opus-5-5".into(),
            created: "2026-12-17T10:00:00Z".into(),
        };
        let mut sc = Sidecar {
            hash: "blake3:abc".into(),
            tags: vec!["night".into()],
            suggestions: vec![
                s("tag", "dusk"),
                s("tag", "cobblestones"),
                s("place", "Beacon Hill"),
                s("caption", "Wet street at dusk"),
            ],
            ..Default::default()
        };
        write(&photo, &sc).unwrap();
        assert_eq!(read(&photo).unwrap(), Some(sc.clone()));
        // Suggestions are not tags until accepted.
        let xml = fs::read_to_string(path_for(&photo)).unwrap();
        assert!(!xml.contains("<rdf:li>dusk</rdf:li>"), "{xml}");

        sc.accept(|s| s.value == "dusk" || s.kind != SuggestionKind::Tag);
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
