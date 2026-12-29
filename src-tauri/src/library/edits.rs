//! Changes a person makes to photos: edits, and suggestion reviews.

use super::Library;
use crate::error::Result;
use crate::index::Asset;
use crate::vault::edit::Edit;
use crate::vault::review::Before;
use crate::vault::suggestion::Pick;

impl Library {
    /// Returns the photos as the index now has them, so the page shows what was written.
    pub fn edit_assets(&self, ids: &[i64], edit: &Edit) -> Result<Vec<Asset>> {
        edit.check()?;
        for &id in ids {
            self.update_sidecar(&self.photo(id)?, |sidecar| sidecar.apply(edit))?;
        }
        self.index.get(ids, &self.cache)
    }

    /// Take back what a review decided, leaving each photo as it was before.
    pub fn undecide_photos(&self, photos: &[Before]) -> Result<Vec<Asset>> {
        for before in photos {
            self.update_sidecar(&self.photo(before.id)?, |sidecar| sidecar.undecide(before))?;
        }
        let ids: Vec<i64> = photos.iter().map(|before| before.id).collect();
        self.index.get(&ids, &self.cache)
    }

    /// Accept or reject the waiting suggestions `pick` matches on every photo in `ids`.
    pub fn review_suggestions(&self, ids: &[i64], accept: bool, pick: &Pick) -> Result<Vec<Asset>> {
        for &id in ids {
            self.update_sidecar(&self.photo(id)?, |sidecar| {
                if accept {
                    sidecar.accept(|s| pick.matches(s));
                } else {
                    sidecar.reject(|s| pick.matches(s));
                }
            })?;
        }
        self.index.get(ids, &self.cache)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::ImportOptions;
    use crate::library::test_support::*;
    use crate::vault::sidecar;
    use crate::vault::suggestion::{Status, Suggestion, SuggestionKind};

    #[test]
    fn edits_reach_the_sidecar_and_the_index() {
        let (tmp, library) = new_library();
        library
            .import(&copy_fixture("scans", &tmp.path().join("scans")), &ImportOptions::default(), |_, _| {})
            .unwrap();
        let ids: Vec<i64> = library.assets().unwrap().iter().map(|a| a.id).collect();

        library.edit_assets(&ids[..2], &Edit::AddTags(vec!["Places | Boston".into()])).unwrap();
        library.edit_assets(&ids[..1], &Edit::Rating(4)).unwrap();

        let assets = library.assets().unwrap();
        assert_eq!(assets[0].tags, ["Places|Boston"]);
        assert_eq!(assets[1].tags, ["Places|Boston"]);
        assert!(assets[2].tags.is_empty());
        assert_eq!(assets[0].rating, 4);
        let on_disk = sidecar::read(&library.photo(ids[0]).unwrap()).unwrap().unwrap();
        assert_eq!((on_disk.rating, on_disk.tags), (4, vec!["Places|Boston".to_string()]));
    }

    #[test]
    fn reviews_only_the_picked_suggestions() {
        let (tmp, library) = new_library();
        library
            .import(&copy_fixture("scans", &tmp.path().join("scans")), &ImportOptions::default(), |_, _| {})
            .unwrap();
        let id = library.assets().unwrap()[0].id;
        let photo = library.photo(id).unwrap();
        let suggestion = |kind: &str, value: &str| Suggestion {
            kind: kind.to_string().into(),
            value: value.into(),
            confidence: 0.8,
            ..Default::default()
        };
        library
            .update_sidecar(&photo, |s| {
                s.suggestions = vec![suggestion("tag", "dusk"), suggestion("place", "Boston")]
            })
            .unwrap();

        let pick = Pick { kind: Some(SuggestionKind::Place), value: Some("Boston".into()) };
        library.review_suggestions(&[id], true, &pick).unwrap();
        let asset = &library.assets().unwrap()[0];
        assert_eq!(asset.tags, ["Places|Boston"]);
        assert_eq!(asset.suggestions.iter().map(|s| s.value.as_str()).collect::<Vec<_>>(), ["dusk"]);

        library.review_suggestions(&[id], false, &Pick::default()).unwrap();
        assert!(library.assets().unwrap()[0].suggestions.is_empty());
        let kept = sidecar::read(&photo).unwrap().unwrap().suggestions;
        assert_eq!(
            kept.iter().map(|s| &s.status).collect::<Vec<_>>(),
            [&Status::Rejected, &Status::Accepted]
        );
    }

    /// ImageIO reads the EXIF, so this only runs on a Mac.
    #[cfg(target_os = "macos")]
    #[test]
    fn film_details_are_set_on_many_photos_and_cleared() {
        use crate::dates::DateSource;

        let (tmp, library) = new_library();
        library
            .import(&copy_fixture("scans", &tmp.path().join("scans")), &ImportOptions::default(), |_, _| {})
            .unwrap();
        let ids: Vec<i64> = library.assets().unwrap().iter().map(|a| a.id).collect();
        let edit = |edit: Edit| library.edit_assets(&ids, &edit).unwrap().remove(0);

        let file = edit(Edit::Rating(1));
        assert_eq!(file.date_source, DateSource::Exif);
        assert!(file.camera.is_some() && file.captured_at.is_some());
        let scan = edit(Edit::Stock(" Kodak Portra 400 ".into()));
        assert_eq!(scan.stock.as_deref(), Some("Kodak Portra 400"));
        assert_eq!((scan.camera, scan.captured_at), (None, None), "the file's facts are the scanner's");
        assert_eq!(
            (scan.shot_date, scan.date_source),
            (None, DateSource::Unknown),
            "a scan's date isn't its shot date"
        );

        assert!(library.edit_assets(&ids, &Edit::ShotDate("14 August".into())).is_err());
        let dated = edit(Edit::ShotDate("2026-08-14T10:30".into()));
        assert_eq!(
            (dated.shot_date.as_deref(), dated.date_source),
            (Some("2026-08-14T10:30"), DateSource::Set)
        );
        assert_eq!(edit(Edit::Camera(" FM2 ".into())).set_camera.as_deref(), Some("FM2"));
        assert_eq!(edit(Edit::Camera("".into())).set_camera, None);
        edit(Edit::ShotDate("".into()));
        assert_eq!(edit(Edit::Stock("".into())).shot_date, file.captured_at, "back to the file's");
    }
}
