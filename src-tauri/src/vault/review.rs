//! What was decided about a photo in a review. Lives in its sidecar, so stopping halfway, or
//! carrying on from another Mac, picks up at the same photo.

use crate::dates;
use crate::vault::sidecar::Sidecar;
use serde::{Deserialize, Serialize};

/// A photo nobody has decided about has none.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(from = "String", into = "String")]
pub enum Review {
    /// Looked at and left for later.
    Skipped,
    /// Kept, or removed if it's in Recently Deleted.
    Reviewed,
    /// Written by a newer Fixer: kept, and shown as decided.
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
}

/// What a photo's sidecar said before a decision, for taking that decision back. Another open
/// review may count the one before.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Before {
    pub id: i64,
    pub review: Option<Review>,
    pub reviewed_at: Option<String>,
}

impl Review {
    pub fn as_str(&self) -> &str {
        match self {
            Review::Skipped => "skipped",
            Review::Reviewed => "reviewed",
            Review::Other(review) => review,
        }
    }
}

impl From<String> for Review {
    fn from(review: String) -> Self {
        match review.as_str() {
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
        self.review = match decision {
            Decision::Kept | Decision::Removed => Some(Review::Reviewed),
            Decision::Skipped => Some(Review::Skipped),
        };
        self.reviewed_at = dates::timestamp();
        if decision != Decision::Removed {
            self.deleted_at.clear();
        } else if self.deleted_at.is_empty() {
            self.deleted_at = dates::timestamp();
        }
    }

    pub fn undecide(&mut self, before: &Before) {
        self.review = before.review.clone();
        self.reviewed_at = before.reviewed_at.clone().unwrap_or_default();
        self.deleted_at.clear();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_decision_takes_back_the_one_before() {
        let mut sidecar = Sidecar::default();
        sidecar.decide(Decision::Removed);
        assert_eq!(sidecar.review, Some(Review::Reviewed));
        let removed_at = sidecar.deleted_at.clone();
        assert!(!removed_at.is_empty());
        for (decision, review) in [(Decision::Skipped, Review::Skipped), (Decision::Kept, Review::Reviewed)] {
            sidecar.decide(Decision::Removed);
            sidecar.decide(decision);
            assert_eq!((sidecar.review.clone(), sidecar.deleted_at.as_str()), (Some(review), ""));
            assert!(!sidecar.reviewed_at.is_empty());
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
