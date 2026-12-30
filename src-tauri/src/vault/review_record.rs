//! Reviews: lists of photos to look through, open until a person says they're done. The list
//! lives in `.fixer/reviews/<id>.json`; what was decided about each photo is in its sidecar.

use crate::dates;
use crate::error::{Error, Result};
use crate::vault::{FIXER_DIR, files};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct ReviewRecord {
    pub id: String,
    pub name: String,
    /// A decision made about a photo before this says nothing about it here.
    pub started_at: String,
    /// Empty while it's open.
    pub finished_at: String,
    /// The name of the list it was started from; empty for an import's own.
    pub started_from: String,
    /// Where in the app that list is, as the page wrote it.
    pub back_to: String,
    /// Content hashes. `None` is every photo imported at `started_at`.
    pub photos: Option<Vec<String>>,
}

fn dir(vault: &Path) -> PathBuf {
    vault.join(FIXER_DIR).join("reviews")
}

fn path(vault: &Path, id: &str) -> Result<PathBuf> {
    files::record_path(&dir(vault), id).ok_or_else(|| Error::invalid("Not a review id."))
}

/// Saves a new review, giving it an id.
pub fn add(vault: &Path, review: ReviewRecord) -> Result<ReviewRecord> {
    let review = ReviewRecord { id: files::new_id(), ..review };
    files::write_json(&path(vault, &review.id)?, &review)?;
    Ok(review)
}

/// Finish a review, or open it again. A finished one is kept.
pub fn set_finished(vault: &Path, id: &str, finished: bool) -> Result<()> {
    let path = path(vault, id)?;
    let mut review: ReviewRecord =
        files::read_json(&path)?.ok_or_else(|| Error::invalid("That review isn't in this vault."))?;
    review.finished_at = if finished { dates::timestamp() } else { String::new() };
    files::write_json(&path, &review)
}

/// List a photo by the hash it has now. `keep` leaves the old one in too, for another photo.
pub fn follow_hash(vault: &Path, before: &str, now: &str, keep: bool) -> Result<()> {
    let reviews: Vec<ReviewRecord> = files::read_json_dir(&dir(vault))?;
    for mut review in reviews {
        let Some(hashes) = review.photos.as_mut().filter(|hashes| hashes.iter().any(|hash| hash == before))
        else {
            continue;
        };
        hashes.retain(|hash| keep || hash != before);
        hashes.push(now.to_string());
        hashes.sort();
        hashes.dedup();
        files::write_json(&path(vault, &review.id)?, &review)?;
    }
    Ok(())
}

/// The ones still open, newest first.
pub fn load_open(vault: &Path) -> Result<Vec<ReviewRecord>> {
    let mut reviews: Vec<ReviewRecord> = files::read_json_dir(&dir(vault))?;
    reviews.retain(|review| review.finished_at.is_empty());
    reviews.sort_by(|a, b| b.started_at.cmp(&a.started_at).then_with(|| a.id.cmp(&b.id)));
    Ok(reviews)
}
