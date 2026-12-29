//! Reviews a person starts and finishes, over any list of photos.

use super::Library;
use crate::dates;
use crate::error::{Error, Result};
use crate::vault::review_record::{self, ReviewRecord};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

/// An open review as the page shows it.
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct OpenReview {
    pub id: String,
    pub name: String,
    pub started_at: String,
    pub started_from: String,
    pub back_to: String,
    /// Its photos still in the vault, including any now in Recently Deleted.
    pub ids: Vec<i64>,
}

#[derive(Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct NewReview {
    pub name: String,
    pub started_from: String,
    pub back_to: String,
    pub ids: Vec<i64>,
}

impl Library {
    pub fn open_reviews(&self) -> Result<Vec<OpenReview>> {
        let reviews = review_record::load_open(&self.vault.path)?;
        if reviews.is_empty() {
            return Ok(Vec::new());
        }
        let mut by_hash = HashMap::new();
        let mut by_import: HashMap<String, Vec<i64>> = HashMap::new();
        for photo in self.index.contents()? {
            by_import.entry(photo.imported_at).or_default().push(photo.id);
            by_hash.entry(photo.hash).or_insert(photo.id);
        }
        Ok(reviews
            .into_iter()
            .map(|review| {
                let ids = match &review.photos {
                    Some(hashes) => hashes.iter().filter_map(|hash| by_hash.get(hash).copied()).collect(),
                    None => by_import.get(&review.started_at).cloned().unwrap_or_default(),
                };
                OpenReview {
                    id: review.id,
                    name: review.name,
                    started_at: review.started_at,
                    started_from: review.started_from,
                    back_to: review.back_to,
                    ids,
                }
            })
            .collect())
    }

    /// Open a review of exactly these photos. Nothing about the photos changes.
    pub fn start_review(&self, new: NewReview) -> Result<OpenReview> {
        let wanted: HashSet<i64> = new.ids.iter().copied().collect();
        let photos = self.index.contents()?;
        let mut hashes: Vec<String> =
            photos.into_iter().filter(|photo| wanted.contains(&photo.id)).map(|photo| photo.hash).collect();
        hashes.sort();
        hashes.dedup();
        if hashes.is_empty() {
            return Err(Error::invalid("There are no photos to review."));
        }
        let record = {
            let _editing = self.lock_edits();
            review_record::add(
                &self.vault.path,
                ReviewRecord {
                    name: new.name,
                    started_at: dates::timestamp(),
                    started_from: new.started_from,
                    back_to: new.back_to,
                    photos: Some(hashes),
                    ..Default::default()
                },
            )?
        };
        self.open_reviews()?
            .into_iter()
            .find(|review| review.id == record.id)
            .ok_or_else(|| Error::invalid("That review isn't in this vault."))
    }

    /// Finish a review, or open it again.
    pub fn set_review_finished(&self, id: &str, finished: bool) -> Result<()> {
        let _editing = self.lock_edits();
        review_record::set_finished(&self.vault.path, id, finished)
    }

    /// Open the review of what the import at `imported_at` brought in.
    pub(super) fn review_import(&self, name: String, imported_at: &str) -> Result<()> {
        let _editing = self.lock_edits();
        let started_at = imported_at.to_string();
        review_record::add(&self.vault.path, ReviewRecord { name, started_at, ..Default::default() })?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::super::ImportOptions;
    use super::super::test_support::{copy_fixture, new_library, reopen_without_index};
    use super::*;
    use crate::vault::edit::Edit;
    use crate::vault::review::Decision;

    fn library_with_photos() -> (tempfile::TempDir, Library, Vec<i64>) {
        let (tmp, library) = new_library();
        let folder = copy_fixture("scans", &tmp.path().join("scans"));
        library.import(&folder, &ImportOptions::default(), |_, _| {}).unwrap();
        let ids = library.assets().unwrap().iter().map(|a| a.id).collect();
        (tmp, library, ids)
    }

    fn names(library: &Library, ids: &[i64]) -> Vec<String> {
        let mut names: Vec<String> = library
            .assets()
            .unwrap()
            .into_iter()
            .filter(|a| ids.contains(&a.id))
            .map(|a| a.original_filename)
            .collect();
        names.sort();
        names
    }

    #[test]
    fn a_review_keeps_the_photos_it_started_with_on_any_mac() {
        let (tmp, library, ids) = library_with_photos();
        let chosen = ids[..2].to_vec();
        let new =
            NewReview { name: "Two".into(), back_to: "/photos".into(), ids: chosen, ..Default::default() };
        let started = library.start_review(new).unwrap();
        assert_eq!(library.open_reviews().unwrap(), std::slice::from_ref(&started));
        assert!(library.assets().unwrap().iter().all(|a| a.review.is_none()));

        library.edit_assets(&started.ids[..1], &Edit::Review(Decision::Removed)).unwrap();
        let before = names(&library, &started.ids);
        assert_eq!(before.len(), 2);

        let library = reopen_without_index(&tmp, library);
        library.sync(|_, _| {}).unwrap();
        let again = library.open_reviews().unwrap().remove(0);
        assert_eq!((again.id, again.back_to.as_str()), (started.id, "/photos"));
        assert_eq!(names(&library, &again.ids), before);
    }

    #[test]
    fn a_review_is_open_until_its_finished_and_can_be_opened_again() {
        let (_tmp, library, ids) = library_with_photos();
        let started = library.start_review(NewReview { ids, ..Default::default() }).unwrap();
        library.edit_assets(&started.ids, &Edit::Review(Decision::Kept)).unwrap();
        assert_eq!(library.open_reviews().unwrap().len(), 1);

        library.set_review_finished(&started.id, true).unwrap();
        assert!(library.open_reviews().unwrap().is_empty());
        library.set_review_finished(&started.id, false).unwrap();
        assert_eq!(library.open_reviews().unwrap(), [started]);

        assert!(library.set_review_finished("../kit", true).is_err());
        assert!(library.start_review(NewReview::default()).is_err());
    }
}
