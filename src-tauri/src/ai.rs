//! AI suggestions from Claude. Off by default; nothing leaves the Mac until the user
//! turns it on, saves a key and confirms a run.

use crate::{Res, err};
use serde::{Deserialize, Serialize};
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

#[cfg(test)]
mod tests {
    use super::*;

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
