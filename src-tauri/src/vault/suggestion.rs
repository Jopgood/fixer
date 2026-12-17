//! AI suggestions, kept in the sidecar (`fixer:Suggestions`) with their source and
//! confidence. Nothing here is a fact until a person accepts it; rejected ones stay, so
//! they aren't suggested again.

use crate::tags;
use crate::vault::sidecar::Sidecar;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Suggestion {
    pub kind: SuggestionKind,
    pub value: String,
    pub confidence: f64,
    pub status: Status,
    /// The model that made it.
    pub model: String,
    pub created: String,
}

/// What a suggestion would become if accepted.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(from = "String", into = "String")]
pub enum SuggestionKind {
    #[default]
    Tag,
    Caption,
    /// Filed as a tag under `Places`.
    Place,
    /// Written by a newer Fixer: kept as it is so rewriting the sidecar doesn't lose it.
    Other(String),
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(from = "String", into = "String")]
pub enum Status {
    /// Waiting for a person.
    #[default]
    Suggested,
    Accepted,
    Rejected,
    /// Written by a newer Fixer: kept, never shown as waiting.
    Other(String),
}

impl SuggestionKind {
    pub fn as_str(&self) -> &str {
        match self {
            SuggestionKind::Tag => "tag",
            SuggestionKind::Caption => "caption",
            SuggestionKind::Place => "place",
            SuggestionKind::Other(kind) => kind,
        }
    }
}

impl From<String> for SuggestionKind {
    fn from(kind: String) -> Self {
        match kind.as_str() {
            "tag" => SuggestionKind::Tag,
            "caption" => SuggestionKind::Caption,
            "place" => SuggestionKind::Place,
            _ => SuggestionKind::Other(kind),
        }
    }
}

impl From<SuggestionKind> for String {
    fn from(kind: SuggestionKind) -> Self {
        kind.as_str().to_string()
    }
}

impl Status {
    pub fn as_str(&self) -> &str {
        match self {
            Status::Suggested => "suggested",
            Status::Accepted => "accepted",
            Status::Rejected => "rejected",
            Status::Other(status) => status,
        }
    }
}

impl From<String> for Status {
    fn from(status: String) -> Self {
        match status.as_str() {
            "suggested" => Status::Suggested,
            "accepted" => Status::Accepted,
            "rejected" => Status::Rejected,
            _ => Status::Other(status),
        }
    }
}

impl From<Status> for String {
    fn from(status: Status) -> Self {
        status.as_str().to_string()
    }
}

/// Which waiting suggestions a review applies to: all of them, or one kind and value
/// (`tag` / `dusk`), as the Suggestions view groups them.
#[derive(Debug, Default, Clone)]
pub struct Pick {
    pub kind: Option<SuggestionKind>,
    pub value: Option<String>,
}

impl Pick {
    pub fn matches(&self, suggestion: &Suggestion) -> bool {
        self.kind.as_ref().is_none_or(|kind| *kind == suggestion.kind)
            && self.value.as_ref().is_none_or(|value| *value == suggestion.value)
    }
}

impl Sidecar {
    /// The suggestions still waiting for a person.
    pub fn pending(&self) -> impl Iterator<Item = &Suggestion> {
        self.suggestions.iter().filter(|s| s.status == Status::Suggested)
    }

    /// Accept the waiting suggestions `pick` matches: tags and places become ordinary
    /// tags (`Places|…`), a caption fills `dc:description`.
    pub fn accept(&mut self, pick: impl Fn(&Suggestion) -> bool) {
        for suggestion in self.suggestions.iter_mut().filter(|s| s.status == Status::Suggested && pick(s)) {
            let tag = match &suggestion.kind {
                SuggestionKind::Caption => {
                    self.caption = suggestion.value.clone();
                    None
                }
                SuggestionKind::Place => Some(format!("{}|{}", tags::PLACES, suggestion.value)),
                SuggestionKind::Tag | SuggestionKind::Other(_) => Some(suggestion.value.clone()),
            };
            if let Some(tag) = tag.filter(|tag| !self.tags.contains(tag)) {
                self.tags.push(tag);
            }
            suggestion.status = Status::Accepted;
        }
    }

    pub fn reject(&mut self, pick: impl Fn(&Suggestion) -> bool) {
        for suggestion in self.suggestions.iter_mut().filter(|s| s.status == Status::Suggested && pick(s)) {
            suggestion.status = Status::Rejected;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn suggestion(kind: &str, value: &str) -> Suggestion {
        Suggestion {
            kind: kind.to_string().into(),
            value: value.into(),
            confidence: 0.8,
            ..Default::default()
        }
    }

    #[test]
    fn kinds_and_statuses_round_trip_including_unknown_ones() {
        let json = r#"{"kind":"colour","value":"red","confidence":0.5,"status":"snoozed","model":"m","created":"t"}"#;
        let s: Suggestion = serde_json::from_str(json).unwrap();
        assert_eq!(
            (&s.kind, &s.status),
            (&SuggestionKind::Other("colour".into()), &Status::Other("snoozed".into()))
        );
        assert_eq!(serde_json::to_string(&s).unwrap(), json);
        assert_eq!(serde_json::to_value(suggestion("place", "x")).unwrap()["kind"], "place");
    }

    #[test]
    fn accept_files_places_and_sets_the_caption() {
        let mut sidecar = Sidecar {
            tags: vec!["night".into()],
            suggestions: vec![
                suggestion("tag", "dusk"),
                suggestion("tag", "night"),
                suggestion("place", "Beacon Hill"),
                suggestion("caption", "Wet street"),
            ],
            ..Default::default()
        };
        sidecar.accept(|_| true);
        assert_eq!(sidecar.tags, ["night", "dusk", "Places|Beacon Hill"]);
        assert_eq!(sidecar.caption, "Wet street");
        assert_eq!(sidecar.pending().count(), 0);
    }

    #[test]
    fn a_pick_narrows_the_review() {
        let mut sidecar = Sidecar {
            suggestions: vec![suggestion("tag", "dusk"), suggestion("tag", "crowd")],
            ..Default::default()
        };
        let pick = Pick { kind: Some(SuggestionKind::Tag), value: Some("crowd".into()) };
        sidecar.reject(|s| pick.matches(s));
        assert_eq!(sidecar.pending().map(|s| s.value.as_str()).collect::<Vec<_>>(), ["dusk"]);
        assert!(sidecar.tags.is_empty());
        // A review only touches waiting suggestions.
        sidecar.accept(|_| true);
        assert_eq!(sidecar.suggestions[1].status, Status::Rejected);
    }
}
