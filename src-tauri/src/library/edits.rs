//! Changes a person makes to photos: edits from the grid, suggestion reviews, and a
//! frame's own date, camera and lens.

use super::Library;
use crate::dates;
use crate::error::Result;
use crate::index::Asset;
use crate::vault::edit::Edit;
use crate::vault::suggestion::Pick;

/// What a frame on a roll sets for itself. Empty clears one back to the roll's value.
#[derive(Debug, Default, Clone)]
pub struct FrameOverrides {
    pub shot_date: String,
    pub camera: String,
    pub lens: String,
}

impl Library {
    /// Returns the photos as the index now has them, so the page shows what was written.
    pub fn edit_assets(&self, ids: &[i64], edit: &Edit) -> Result<Vec<Asset>> {
        for &id in ids {
            self.update_sidecar(&self.photo(id)?, |sidecar| sidecar.apply(edit))?;
        }
        self.index.get(ids, &self.cache)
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

    pub fn update_frame(&self, id: i64, frame: FrameOverrides) -> Result<()> {
        dates::check_with_time(&frame.shot_date)?;
        self.update_sidecar(&self.photo(id)?, |sidecar| {
            sidecar.shot_date = frame.shot_date;
            sidecar.camera = frame.camera.trim().into();
            sidecar.lens = frame.lens.trim().into();
        })?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::test_support::*;
    use crate::vault::sidecar;
    use crate::vault::suggestion::{Status, Suggestion, SuggestionKind};

    #[test]
    fn edits_reach_the_sidecar_and_the_index() {
        let (tmp, library) = new_library();
        library.import(&copy_fixture("scans", &tmp.path().join("scans")), |_, _| {}).unwrap();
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
        library.import(&copy_fixture("scans", &tmp.path().join("scans")), |_, _| {}).unwrap();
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

    #[test]
    fn frame_overrides_are_checked_and_trimmed() {
        let (tmp, library) = new_library();
        library.import(&copy_fixture("scans", &tmp.path().join("scans")), |_, _| {}).unwrap();
        let id = library.assets().unwrap()[0].id;
        let set = |shot_date: &str| FrameOverrides {
            shot_date: shot_date.into(),
            camera: " FM2 ".into(),
            lens: "".into(),
        };

        assert!(library.update_frame(id, set("14 August")).is_err());
        library.update_frame(id, set("2026-08-14T10:30")).unwrap();
        let asset = library.assets().unwrap().into_iter().find(|a| a.id == id).unwrap();
        assert_eq!(
            (asset.set_shot_date.as_deref(), asset.set_camera.as_deref()),
            (Some("2026-08-14T10:30"), Some("FM2"))
        );
        assert_eq!(asset.set_lens, None);
    }
}
