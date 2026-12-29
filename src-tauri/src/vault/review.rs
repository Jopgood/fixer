//! Where a photo has got to in being looked through after it came in. Lives in its sidecar,
//! so stopping halfway, or carrying on from another Mac, picks up at the same photo.

use crate::dates;
use crate::vault::sidecar::Sidecar;
use serde::{Deserialize, Serialize};

/// A photo that was never up for review has none.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(from = "String", into = "String")]
pub enum Review {
    Waiting,
    /// Looked at and left for later.
    Skipped,
    /// Kept, or removed if it's in Recently Deleted.
    Reviewed,
    /// Written by a newer Fixer: kept, never shown as waiting.
    Other(String),
}

/// What a person says about a photo as they go through them.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Decision {
    Kept,
    /// Into Recently Deleted.
    Removed,
    Skipped,
    /// Takes back any of the others.
    Waiting,
}

impl Review {
    pub fn as_str(&self) -> &str {
        match self {
            Review::Waiting => "waiting",
            Review::Skipped => "skipped",
            Review::Reviewed => "reviewed",
            Review::Other(review) => review,
        }
    }
}

impl From<String> for Review {
    fn from(review: String) -> Self {
        match review.as_str() {
            "waiting" => Review::Waiting,
            "skipped" => Review::Skipped,
            "reviewed" => Review::Reviewed,
            _ => Review::Other(review),
        }
    }
}

impl From<Review> for String {
    fn from(review: Review) -> Self {
        review.as_str().to_string()
    }
}

impl Sidecar {
    pub fn decide(&mut self, decision: Decision) {
        self.review = Some(match decision {
            Decision::Kept | Decision::Removed => Review::Reviewed,
            Decision::Skipped => Review::Skipped,
            Decision::Waiting => Review::Waiting,
        });
        if decision != Decision::Removed {
            self.deleted_at.clear();
        } else if self.deleted_at.is_empty() {
            self.deleted_at = dates::timestamp();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_decision_takes_back_the_one_before() {
        let mut sidecar = Sidecar { review: Some(Review::Waiting), ..Default::default() };
        sidecar.decide(Decision::Removed);
        assert_eq!(sidecar.review, Some(Review::Reviewed));
        let removed_at = sidecar.deleted_at.clone();
        assert!(!removed_at.is_empty());
        for (decision, review) in [
            (Decision::Skipped, Review::Skipped),
            (Decision::Kept, Review::Reviewed),
            (Decision::Waiting, Review::Waiting),
        ] {
            sidecar.decide(Decision::Removed);
            sidecar.decide(decision);
            assert_eq!((sidecar.review.clone(), sidecar.deleted_at.as_str()), (Some(review), ""));
        }
    }

    #[test]
    fn removing_again_doesnt_reset_the_clock() {
        let long_ago = "2026-08-14T10:30:00Z";
        let mut sidecar = Sidecar { deleted_at: long_ago.into(), ..Default::default() };
        sidecar.decide(Decision::Removed);
        assert_eq!(sidecar.deleted_at, long_ago);
    }
}
