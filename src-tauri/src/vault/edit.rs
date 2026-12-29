//! The edits a person makes to photos from the grid or the detail panel. Each one
//! changes the sidecar; the index follows.

use crate::dates;
use crate::error::Result;
use crate::tags;
use crate::vault::review::Decision;
use crate::vault::sidecar::Sidecar;
use serde::Deserialize;

/// One change applied to every selected photo. Shaped as `{ kind, value }` on the page.
#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "kind", content = "value", rename_all = "camelCase")]
pub enum Edit {
    Rating(i32),
    Favorite(bool),
    /// Into Recently Deleted, or back out. The file stays where it is either way.
    Deleted(bool),
    Review(Decision),
    /// Display name only; the file keeps its name.
    Title(String),
    /// `dc:description`.
    Caption(String),
    /// These four go back to what the file says when empty.
    Stock(String),
    Camera(String),
    Lens(String),
    ShotDate(String),
    /// Replaces the photo's `Places|…` tags with this place; empty clears them.
    Place(String),
    AddTags(Vec<String>),
    RemoveTags(Vec<String>),
    AddToCollection(String),
    RemoveFromCollection(String),
}

impl Edit {
    pub fn check(&self) -> Result<()> {
        match self {
            Edit::ShotDate(date) => dates::check_with_time(date),
            _ => Ok(()),
        }
    }
}

impl Sidecar {
    pub fn apply(&mut self, edit: &Edit) {
        match edit {
            Edit::Rating(stars) => self.rating = (*stars).clamp(0, 5),
            Edit::Favorite(favorite) => self.favorite = *favorite,
            Edit::Deleted(true) if !self.deleted_at.is_empty() => {}
            Edit::Deleted(true) => self.deleted_at = dates::timestamp(),
            Edit::Deleted(false) => self.deleted_at.clear(),
            Edit::Review(decision) => self.decide(*decision),
            Edit::Title(title) => self.title = title.trim().into(),
            Edit::Caption(caption) => self.caption = caption.trim().into(),
            Edit::Stock(stock) => self.stock = stock.trim().into(),
            Edit::Camera(camera) => self.camera = camera.trim().into(),
            Edit::Lens(lens) => self.lens = lens.trim().into(),
            Edit::ShotDate(date) => self.shot_date = date.clone(),
            Edit::Place(place) => {
                self.tags.retain(|tag| !tags::is_place(tag));
                let place = tags::normalise(place);
                if !place.is_empty() {
                    self.tags.push(format!("{}|{place}", tags::PLACES));
                }
            }
            Edit::AddTags(added) => {
                for tag in added.iter().map(|t| tags::normalise(t)).filter(|t| !t.is_empty()) {
                    if !self.tags.contains(&tag) {
                        self.tags.push(tag);
                    }
                }
            }
            Edit::RemoveTags(removed) => self.tags.retain(|tag| !removed.contains(tag)),
            Edit::AddToCollection(id) => {
                if !self.collections.contains(id) {
                    self.collections.push(id.clone());
                }
            }
            Edit::RemoveFromCollection(id) => self.collections.retain(|c| c != id),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn edit(json: &str) -> Edit {
        serde_json::from_str(json).unwrap()
    }

    #[test]
    fn reads_the_pages_shape() {
        assert!(matches!(edit(r#"{"kind":"addTags","value":["dusk"]}"#), Edit::AddTags(t) if t == ["dusk"]));
        assert!(matches!(
            edit(r#"{"kind":"removeFromCollection","value":"c1"}"#),
            Edit::RemoveFromCollection(_)
        ));
        assert!(matches!(edit(r#"{"kind":"review","value":"kept"}"#), Edit::Review(Decision::Kept)));
        assert!(matches!(edit(r#"{"kind":"shotDate","value":"2026"}"#), Edit::ShotDate(d) if d == "2026"));
    }

    #[test]
    fn applies_each_edit() {
        let mut sidecar = Sidecar { rating: 3, tags: vec!["dusk".into()], ..Default::default() };
        sidecar.apply(&Edit::Rating(9));
        assert_eq!(sidecar.rating, 5);
        sidecar.apply(&Edit::Rating(-4));
        assert_eq!(sidecar.rating, 0);
        sidecar.apply(&Edit::Title(" Lobby ".into()));
        assert_eq!(sidecar.title, "Lobby");
        sidecar.apply(&Edit::AddTags(vec!["dusk".into(), " Places | Boston ".into(), "".into()]));
        assert_eq!(sidecar.tags, ["dusk", "Places|Boston"]);
        sidecar.apply(&Edit::Place(" US | New York ".into()));
        assert_eq!(sidecar.tags, ["dusk", "Places|US|New York"]);
        sidecar.apply(&Edit::Place("".into()));
        assert_eq!(sidecar.tags, ["dusk"]);
        sidecar.apply(&Edit::Place("Boston".into()));
        sidecar.apply(&Edit::RemoveTags(vec!["dusk".into()]));
        assert_eq!(sidecar.tags, ["Places|Boston"]);
        sidecar.apply(&Edit::AddToCollection("c1".into()));
        sidecar.apply(&Edit::AddToCollection("c1".into()));
        assert_eq!(sidecar.collections, ["c1"]);
        sidecar.apply(&Edit::RemoveFromCollection("c1".into()));
        assert!(sidecar.collections.is_empty());
        sidecar.apply(&Edit::Favorite(true));
        assert!(sidecar.favorite);
        sidecar.deleted_at = "2026-08-14T10:30:00Z".into();
        sidecar.apply(&Edit::Deleted(true));
        assert_eq!(sidecar.deleted_at, "2026-08-14T10:30:00Z", "deleting it again doesn't reset the clock");
    }
}
