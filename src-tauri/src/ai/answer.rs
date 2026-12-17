//! Claude's answer, turned into suggestions. Only the fields Fixer asked for are read,
//! and anything the frame already has or the person turned down is dropped.

use super::request::Context;
use crate::error::{Error, Result};
use crate::tags;
use crate::vault::suggestion::{Status, Suggestion, SuggestionKind};
use serde::Deserialize;
use serde_json::Value;

#[derive(Deserialize)]
struct Scored {
    #[serde(alias = "text")]
    name: String,
    confidence: f64,
}

/// Only these fields are read: anything else in the answer (a camera, a date) is ignored.
#[derive(Deserialize)]
struct Answer {
    tags: Vec<Scored>,
    caption: Scored,
    place: Scored,
}

/// Below this, a suggestion isn't shown at all.
const MIN_CONFIDENCE: f64 = 0.3;

/// The prompt asks for up to eight; anything past that is ignored.
const MAX_TAGS: usize = 8;

/// Turn a Messages API response into suggestions, dropping weak ones and anything in `ctx`.
pub fn parse(body: &Value, model: &str, created: &str, ctx: &Context) -> Result<Vec<Suggestion>> {
    let answer = answer(body)?;
    // Anything the frame already has, or the person already turned down, any case, or
    // as the leaf of a tag path (`dusk` matches `Light|dusk`).
    let known = |value: &str| {
        ctx.tags
            .iter()
            .chain(&ctx.avoid)
            .any(|t| t.eq_ignore_ascii_case(value) || tags::leaf(t).eq_ignore_ascii_case(value))
    };
    let mut suggestions: Vec<Suggestion> = Vec::new();
    let mut add = |kind: SuggestionKind, value: String, confidence: f64| {
        let value = value.trim().to_string();
        let repeated = suggestions.iter().any(|s| s.value.eq_ignore_ascii_case(&value));
        if value.is_empty() || confidence < MIN_CONFIDENCE || known(&value) || repeated {
            return;
        }
        suggestions.push(Suggestion {
            kind,
            value,
            confidence: confidence.clamp(0.0, 1.0),
            status: Status::Suggested,
            model: model.into(),
            created: created.into(),
        });
    };
    for tag in answer.tags.into_iter().take(MAX_TAGS) {
        add(SuggestionKind::Tag, tags::normalise(&tag.name), tag.confidence);
    }
    // A place becomes one level under `Places`, so it can't carry its own path.
    add(SuggestionKind::Place, answer.place.name.replace('|', " "), answer.place.confidence);
    add(SuggestionKind::Caption, answer.caption.name, answer.caption.confidence);
    Ok(suggestions)
}

fn answer(body: &Value) -> Result<Answer> {
    match body["stop_reason"].as_str() {
        Some("refusal") => return Err(Error::Ai("Claude declined to describe this frame.".into())),
        Some("max_tokens") => return Err(Error::Ai("Claude's answer was cut off.".into())),
        _ => {}
    }
    let text = body["content"]
        .as_array()
        .and_then(|blocks| blocks.iter().find(|b| b["type"] == "text"))
        .and_then(|b| b["text"].as_str())
        .ok_or_else(|| Error::Ai("Claude's answer had no text.".into()))?;
    serde_json::from_str(text)
        .map_err(|e| Error::Ai(format!("Claude's answer wasn't in the expected form: {e}")))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn answer(text: &str) -> Value {
        json!({"stop_reason": "end_turn", "content": [{"type": "thinking", "thinking": "…"}, {"type": "text", "text": text}]})
    }

    #[test]
    fn parses_filters_and_ignores_extras() {
        let ctx = Context {
            tags: vec!["Places|Boston".into(), "night".into()],
            avoid: vec!["crowd".into()],
            ..Default::default()
        };
        let body = answer(
            r#"{"tags":[{"name":"dusk","confidence":0.9},{"name":" Weather | rain ","confidence":0.6},
            {"name":"Night","confidence":0.9},{"name":"crowd","confidence":0.8},{"name":"blur","confidence":0.1},{"name":"dusk","confidence":0.5}],
            "caption":{"text":"Wet street at dusk","confidence":0.8},"place":{"name":"Boston","confidence":0.9},
            "camera":"Leica M6","film_stock":"Portra 400","date":"1999-01-01"}"#,
        );
        let s = parse(&body, "claude-opus-5-5", "2026-12-17T10:00:00Z", &ctx).unwrap();
        let got: Vec<_> = s.iter().map(|s| (s.kind.as_str(), s.value.as_str())).collect();
        // Known tags (any case, or a leaf of a path), avoided ones, weak ones and repeats are dropped;
        // stock, camera and date in the answer are never read.
        assert_eq!(got, [("tag", "dusk"), ("tag", "Weather|rain"), ("caption", "Wet street at dusk")]);
        assert!(s.iter().all(|s| s.status == Status::Suggested && s.model == "claude-opus-5-5"));
    }

    #[test]
    fn refusal_and_malformed_answers_are_errors() {
        let ctx = Context::default();
        assert!(parse(&json!({"stop_reason": "refusal", "content": []}), "m", "t", &ctx).is_err());
        assert!(parse(&answer("not json"), "m", "t", &ctx).is_err());
        assert!(parse(&answer(r#"{"tags":[]}"#), "m", "t", &ctx).is_err());
        assert!(parse(&json!({"stop_reason": "max_tokens", "content": []}), "m", "t", &ctx).is_err());
    }
}
