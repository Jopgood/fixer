//! AI suggestions from Claude. Off by default; nothing leaves the Mac until the user
//! turns it on, saves a key and confirms a run.

use crate::sidecar::Suggestion;
use crate::{Res, err};
use base64::Engine;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::path::Path;

/// Per Mac and per vault, beside the index (never in the vault).
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub enabled: bool,
    pub model: String,
    /// Send the vault's most-used tags so Claude reuses them.
    pub send_tags: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Settings { enabled: false, model: MODELS[0].id.into(), send_tags: true }
    }
}

pub struct Model {
    pub id: &'static str,
    pub label: &'static str,
    /// List price, dollars per million tokens.
    pub input: f64,
    pub output: f64,
}

pub const MODELS: [Model; 3] = [
    Model { id: "claude-opus-5-5", label: "Claude Opus 5.5", input: 4.0, output: 20.0 },
    Model { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", input: 2.0, output: 10.0 },
    Model { id: "claude-haiku-5-5", label: "Claude Haiku 5.5", input: 0.10, output: 0.50 },
];

pub fn model(id: &str) -> &'static Model {
    MODELS.iter().find(|m| m.id == id).unwrap_or(&MODELS[0])
}

/// Rough cost in dollars of sending `frames` frames.
/// ponytail: fixed per-frame token guess (≈1,300 in, ≈300 out); swap in measured usage later.
pub fn estimate(model_id: &str, frames: usize) -> f64 {
    let m = model(model_id);
    frames as f64 * (1300.0 * m.input + 300.0 * m.output) / 1e6
}

pub fn load(index_dir: &Path) -> Settings {
    std::fs::read(index_dir.join("ai.json")).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
}

pub fn save(index_dir: &Path, s: &Settings) -> Res<()> {
    std::fs::write(index_dir.join("ai.json"), serde_json::to_vec_pretty(s).unwrap()).map_err(err)
}

// The API key lives in the login Keychain, one for the whole Mac.
const SERVICE: &str = "photos.fixer.app";
const ACCOUNT: &str = "anthropic-api-key";

pub fn key() -> Option<String> {
    let b = security_framework::passwords::get_generic_password(SERVICE, ACCOUNT).ok()?;
    String::from_utf8(b).ok().filter(|k| !k.is_empty())
}

/// An empty key removes it.
pub fn set_key(k: &str) -> Res<()> {
    let k = k.trim();
    if k.is_empty() {
        let _ = security_framework::passwords::delete_generic_password(SERVICE, ACCOUNT);
        return Ok(());
    }
    security_framework::passwords::set_generic_password(SERVICE, ACCOUNT, k.as_bytes()).map_err(err)
}

/// What Claude is told about a frame besides the picture. Never file names, paths,
/// EXIF or anything about the user.
#[derive(Default)]
pub struct Context {
    pub stock: String,
    /// "Name (place)" of each collection the frame is in.
    pub collections: Vec<String>,
    /// Tags the frame already has.
    pub tags: Vec<String>,
    /// Values already suggested or rejected: don't offer them again.
    pub avoid: Vec<String>,
    /// The vault's most-used tags, if the user allows it.
    pub vocabulary: Vec<String>,
}

const PROMPT: &str = "You help catalogue photographs in a personal photo library. Look at the photo and suggest:
- tags: up to 8 short tags for what is in the frame (subjects, scene, setting, light, weather, mood). Lowercase unless a proper noun. If one of the user's existing tags fits, use it exactly as written, including any | path.
- caption: one plain line, under 15 words, describing what is in the frame. No opinions about the photo.
- place: the specific place, only if you can recognise it; otherwise an empty name.
Give each a confidence from 0 to 1. Never guess the camera, lens, film stock or date: those come from the user.";

/// The Messages API request for one frame. Structured output, so a malformed answer
/// fails to parse instead of turning into bad tags.
pub fn request(model: &str, jpeg: &[u8], ctx: &Context) -> Value {
    let list = |v: &[String]| if v.is_empty() { "none".to_string() } else { v.join("; ") };
    let mut about = format!(
        "Film stock: {}\nCollections: {}\nTags this frame already has (don't repeat): {}\nAlready suggested or rejected (don't repeat): {}",
        if ctx.stock.is_empty() { "unknown" } else { &ctx.stock },
        list(&ctx.collections),
        list(&ctx.tags),
        list(&ctx.avoid),
    );
    if !ctx.vocabulary.is_empty() {
        about += &format!("\nThe user's existing tags: {}", ctx.vocabulary.join("; "));
    }
    let scored = |name: &str| {
        json!({"type": "object", "properties": {name: {"type": "string"}, "confidence": {"type": "number"}},
               "required": [name, "confidence"], "additionalProperties": false})
    };
    json!({
        "model": model,
        "max_tokens": 4000,
        "system": PROMPT,
        "output_config": {
            "effort": "low",
            "format": {"type": "json_schema", "schema": {
                "type": "object",
                "properties": {"tags": {"type": "array", "items": scored("name")}, "caption": scored("text"), "place": scored("name")},
                "required": ["tags", "caption", "place"],
                "additionalProperties": false,
            }},
        },
        "messages": [{"role": "user", "content": [
            {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg",
                "data": base64::engine::general_purpose::STANDARD.encode(jpeg)}},
            {"type": "text", "text": about},
        ]}],
    })
}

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

/// Turn a Messages API response into suggestions, dropping weak ones and anything in `ctx`.
pub fn parse(body: &Value, model: &str, created: &str, ctx: &Context) -> Res<Vec<Suggestion>> {
    match body["stop_reason"].as_str() {
        Some("refusal") => return Err("Claude declined to describe this frame.".into()),
        Some("max_tokens") => return Err("Claude's answer was cut off.".into()),
        _ => {}
    }
    let text = body["content"]
        .as_array()
        .and_then(|c| c.iter().find(|b| b["type"] == "text"))
        .and_then(|b| b["text"].as_str())
        .ok_or("Claude's answer had no text.")?;
    let a: Answer = serde_json::from_str(text).map_err(|e| format!("Claude's answer wasn't in the expected form: {e}"))?;
    let known = |v: &str| {
        ctx.tags.iter().chain(&ctx.avoid).any(|t| t.eq_ignore_ascii_case(v) || t.rsplit('|').next().is_some_and(|l| l.eq_ignore_ascii_case(v)))
    };
    let mut out: Vec<Suggestion> = Vec::new();
    let mut add = |kind: &str, value: String, confidence: f64| {
        let value = value.trim().to_string();
        if value.is_empty() || confidence < MIN_CONFIDENCE || known(&value) || out.iter().any(|s| s.value.eq_ignore_ascii_case(&value)) {
            return;
        }
        let confidence = confidence.clamp(0.0, 1.0);
        out.push(Suggestion { kind: kind.into(), value, confidence, status: "suggested".into(), model: model.into(), created: created.into() });
    };
    for t in a.tags.into_iter().take(8) {
        add("tag", crate::tag_path(&t.name), t.confidence);
    }
    add("place", a.place.name.replace('|', " "), a.place.confidence);
    add("caption", a.caption.name, a.caption.confidence);
    Ok(out)
}

/// One call to the Messages API, retried on rate limits and server errors.
pub async fn call(client: &reqwest::Client, key: &str, body: &Value) -> Res<Value> {
    let mut wait = 2;
    for attempt in 0.. {
        let r = client
            .post("https://api.anthropic.com/v1/messages")
            .header("x-api-key", key)
            .header("anthropic-version", "2026-10-21")
            .json(body)
            .send()
            .await;
        let r = match r {
            Ok(r) => r,
            Err(e) if attempt < 3 => {
                eprintln!("claude: {e}");
                tokio::time::sleep(std::time::Duration::from_secs(wait)).await;
                wait *= 2;
                continue;
            }
            Err(_) => return Err("Couldn't reach Claude. Check your internet connection.".into()),
        };
        let status = r.status();
        let retry_after = r.headers().get("retry-after").and_then(|v| v.to_str().ok()?.parse::<u64>().ok());
        let json: Value = r.json().await.unwrap_or_default();
        if status.is_success() {
            return Ok(json);
        }
        if (status.as_u16() == 429 || status.is_server_error()) && attempt < 3 {
            tokio::time::sleep(std::time::Duration::from_secs(retry_after.unwrap_or(wait))).await;
            wait *= 2;
            continue;
        }
        return Err(match status.as_u16() {
            401 => format!("The API key was refused ({}). Check it in AI settings.", json["error"]["message"].as_str().unwrap_or("no details")),
            _ => format!("Claude returned an error ({status}): {}", json["error"]["message"].as_str().unwrap_or("no details")),
        });
    }
    unreachable!()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn answer(text: &str) -> Value {
        json!({"stop_reason": "end_turn", "content": [{"type": "thinking", "thinking": "…"}, {"type": "text", "text": text}]})
    }

    #[test]
    fn request_has_picture_context_and_schema_only() {
        let ctx = Context { stock: "Kodak Portra 400".into(), collections: vec!["Boston (Beacon Hill)".into()], ..Default::default() };
        let r = request("claude-haiku-5-5", b"jpegbytes", &ctx);
        assert_eq!(r["model"], "claude-haiku-5-5");
        assert_eq!(r["output_config"]["format"]["type"], "json_schema");
        assert_eq!(r["messages"][0]["content"][0]["source"]["media_type"], "image/jpeg");
        let text = r["messages"][0]["content"][1]["text"].as_str().unwrap();
        assert!(text.contains("Kodak Portra 400") && text.contains("Beacon Hill"), "{text}");
        assert!(!text.contains("existing tags"), "vocabulary is only sent when allowed");
    }

    #[test]
    fn parses_filters_and_ignores_extras() {
        let ctx = Context { tags: vec!["Places|Boston".into(), "night".into()], avoid: vec!["crowd".into()], ..Default::default() };
        let body = answer(r#"{"tags":[{"name":"dusk","confidence":0.9},{"name":" Weather | rain ","confidence":0.6},
            {"name":"Night","confidence":0.9},{"name":"crowd","confidence":0.8},{"name":"blur","confidence":0.1},{"name":"dusk","confidence":0.5}],
            "caption":{"text":"Wet street at dusk","confidence":0.8},"place":{"name":"Boston","confidence":0.9},
            "camera":"Leica M6","film_stock":"Portra 400","date":"1999-01-01"}"#);
        let s = parse(&body, "claude-opus-5-5", "2026-12-17T10:00:00Z", &ctx).unwrap();
        let got: Vec<_> = s.iter().map(|s| (s.kind.as_str(), s.value.as_str())).collect();
        // Known tags (any case, or a leaf of a path), avoided ones, weak ones and repeats are dropped;
        // stock, camera and date in the answer are never read.
        assert_eq!(got, [("tag", "dusk"), ("tag", "Weather|rain"), ("caption", "Wet street at dusk")]);
        assert!(s.iter().all(|s| s.status == "suggested" && s.model == "claude-opus-5-5"));
    }

    #[test]
    fn refusal_and_malformed_answers_are_errors() {
        let ctx = Context::default();
        assert!(parse(&json!({"stop_reason": "refusal", "content": []}), "m", "t", &ctx).is_err());
        assert!(parse(&answer("not json"), "m", "t", &ctx).is_err());
        assert!(parse(&answer(r#"{"tags":[]}"#), "m", "t", &ctx).is_err());
        assert!(parse(&json!({"stop_reason": "max_tokens", "content": []}), "m", "t", &ctx).is_err());
    }

    #[test]
    fn off_by_default_and_estimates() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(load(dir.path()), Settings { enabled: false, model: "claude-opus-5-5".into(), send_tags: true });
        let s = Settings { enabled: true, model: "claude-haiku-5-5".into(), send_tags: false };
        save(dir.path(), &s).unwrap();
        assert_eq!(load(dir.path()), s);
        assert!((estimate("claude-opus-5-5", 36) - 0.40).abs() < 0.01);
        assert!(estimate("claude-haiku-5-5", 36) < 0.02);
    }
}
