//! A photo as the index holds it, and as the page receives it.

use crate::dates::{self, DateSource};
use crate::media::Info;
use crate::vault::linked::Original;
use crate::vault::sidecar::Sidecar;
use crate::vault::suggestion::Suggestion;
use serde::Serialize;

/// What goes into the index for one photo: its sidecar, what its file says, and the
/// shot date worked out from those.
pub struct IndexRow {
    /// Relative to the vault.
    pub path: String,
    pub sidecar: Sidecar,
    pub info: Info,
    pub shot_date: Option<String>,
    pub date_source: DateSource,
    pub stamp: String,
}

impl IndexRow {
    pub fn new(path: String, sidecar: Sidecar, info: Info, stamp: String) -> IndexRow {
        let (shot_date, date_source) = dates::shot_date(&sidecar, info.captured_at.as_deref());
        IndexRow { path, sidecar, info, shot_date, date_source, stamp }
    }
}

/// A photo in Recently Deleted.
pub struct DeletedRow {
    pub id: i64,
    pub path: String,
    pub deleted_at: String,
}

/// A photo a linked source left where it was.
pub struct LinkedRow {
    /// Relative to the vault, where only its sidecar is.
    pub path: String,
    pub hash: String,
    /// `linked::file_stamp` when the original was last read.
    pub file_stamp: Option<String>,
    pub captured_at: Option<String>,
    pub deleted: bool,
    pub original: Original,
    pub size: Option<i64>,
}

/// Where a linked photo's original is.
#[derive(Serialize, Debug)]
pub struct Link {
    /// The source's id.
    pub source: String,
    /// Relative to the source's folder.
    pub path: String,
    pub original: Original,
    /// In bytes, once looked at.
    pub size: Option<i64>,
}

/// One photo in the grid. Shaped for the page's `Asset` type.
#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Asset {
    pub id: i64,
    pub path: String,
    /// `None` for a photo in the vault.
    pub link: Option<Link>,
    pub original_filename: String,
    /// Absolute path of the thumbnail, once made.
    pub thumb: Option<String>,
    pub favorite: bool,
    pub imported_at: String,
    /// When it was put in Recently Deleted.
    pub deleted_at: Option<String>,
    pub review: Option<String>,
    pub reviewed_at: Option<String>,
    /// From EXIF.
    pub captured_at: Option<String>,
    pub camera: Option<String>,
    pub lens: Option<String>,
    pub width: Option<i64>,
    pub height: Option<i64>,
    pub stock: Option<String>,
    /// The effective shot date, and where it came from.
    pub shot_date: Option<String>,
    pub date_source: DateSource,
    /// What a person set; `None` means what the file says.
    pub set_shot_date: Option<String>,
    pub set_camera: Option<String>,
    pub set_lens: Option<String>,
    pub rating: i32,
    pub title: Option<String>,
    pub tags: Vec<String>,
    pub collections: Vec<String>,
    pub caption: Option<String>,
    /// Waiting suggestions only.
    pub suggestions: Vec<Suggestion>,
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The page reads these exact keys (src/lib/api/assets.ts); renaming one breaks the grid.
    #[test]
    fn serialises_to_the_pages_shape() {
        let asset = Asset {
            id: 1,
            link: None,
            path: "2026/x.jpg".into(),
            original_filename: "x.jpg".into(),
            thumb: None,
            favorite: false,
            imported_at: String::new(),
            deleted_at: None,
            review: None,
            reviewed_at: None,
            captured_at: None,
            camera: None,
            lens: None,
            width: None,
            height: None,
            stock: None,
            shot_date: None,
            date_source: DateSource::Exif,
            set_shot_date: None,
            set_camera: None,
            set_lens: None,
            rating: 0,
            title: None,
            tags: vec![],
            collections: vec![],
            caption: None,
            suggestions: vec![],
        };
        let json = serde_json::to_value(&asset).unwrap();
        let mut keys: Vec<_> = json.as_object().unwrap().keys().cloned().collect();
        keys.sort();
        let mut expected = [
            "id",
            "importedAt",
            "path",
            "originalFilename",
            "thumb",
            "favorite",
            "deletedAt",
            "review",
            "reviewedAt",
            "capturedAt",
            "camera",
            "lens",
            "width",
            "height",
            "stock",
            "shotDate",
            "dateSource",
            "setShotDate",
            "setCamera",
            "setLens",
            "rating",
            "title",
            "tags",
            "collections",
            "caption",
            "suggestions",
            "link",
        ];
        expected.sort();
        assert_eq!(keys, expected);
        assert_eq!(json["dateSource"], "exif");
    }
}
