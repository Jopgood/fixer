//! The Messages API request for one frame: the picture, what Fixer already knows about
//! it, and a schema for the answer.

use base64::Engine;
use serde_json::{Value, json};

/// What Claude is told about a frame besides the picture. Never file names, paths,
/// EXIF or anything about the user.
#[derive(Default)]
pub struct Context {
    pub stock: String,
    pub collections: Vec<String>,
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
    let mut request = json!({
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
    });
    // Haiku 4.5 refuses a request that sets effort.
    if model.contains("haiku-4-5")
        && let Some(config) = request["output_config"].as_object_mut()
    {
        config.remove("effort");
    }
    request
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn request_has_picture_context_and_schema_only() {
        let ctx = Context {
            stock: "Kodak Portra 400".into(),
            collections: vec!["Boston (Beacon Hill)".into()],
            ..Default::default()
        };
        let r = request("claude-haiku-5-5", b"jpegbytes", &ctx);
        assert_eq!(r["model"], "claude-haiku-5-5");
        assert_eq!(r["output_config"]["effort"], "low");
        let older = request("eu.anthropic.claude-haiku-4-5-20251001-v1:0", b"jpegbytes", &ctx);
        assert!(older["output_config"].get("effort").is_none());
        assert_eq!(r["output_config"]["format"]["type"], "json_schema");
        assert_eq!(r["messages"][0]["content"][0]["source"]["media_type"], "image/jpeg");
        let text = r["messages"][0]["content"][1]["text"].as_str().unwrap();
        assert!(text.contains("Kodak Portra 400") && text.contains("Beacon Hill"), "{text}");
        assert!(!text.contains("existing tags"), "vocabulary is only sent when allowed");
    }
}
