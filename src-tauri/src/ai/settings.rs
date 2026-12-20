//! AI settings, per Mac and per vault, kept beside the index (never in the vault, so
//! turning AI on here doesn't turn it on for another Mac that syncs the vault).

use super::models::MODELS;
use crate::error::{Error, Result};
use crate::vault::files;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

/// Who serves Claude. Both take the same Messages API request and `x-api-key` header.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum Provider {
    #[default]
    Anthropic,
    Bedrock,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub enabled: bool,
    pub provider: Provider,
    /// The AWS region to call; only Bedrock uses it.
    pub region: String,
    pub model: String,
    /// Send the vault's most-used tags so Claude reuses them.
    pub send_tags: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Settings {
            enabled: false,
            provider: Provider::Anthropic,
            region: "us-east-1".into(),
            model: MODELS[0].id.into(),
            send_tags: true,
        }
    }
}

fn path(index_dir: &Path) -> PathBuf {
    index_dir.join("ai.json")
}

impl Settings {
    /// The saved settings; a missing or unreadable file means AI is off.
    pub fn load(index_dir: &Path) -> Settings {
        files::read_json(&path(index_dir)).ok().flatten().unwrap_or_default()
    }

    pub fn save(&self, index_dir: &Path) -> Result<()> {
        files::write_json(&path(index_dir), self)
    }

    /// Where requests go. The region becomes part of the host the key is sent to, so
    /// anything that could point it elsewhere is refused.
    pub fn url(&self) -> Result<String> {
        match self.provider {
            Provider::Anthropic => Ok("https://api.anthropic.com/v1/messages".into()),
            Provider::Bedrock => {
                let region = &self.region;
                let valid = !region.is_empty()
                    && region.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-');
                if !valid {
                    return Err(Error::Ai(format!(
                        "\"{region}\" isn't an AWS region. Check it in AI settings."
                    )));
                }
                Ok(format!("https://bedrock-runtime.{region}.amazonaws.com/anthropic/v1/messages"))
            }
        }
    }

    /// The chosen model's id as the provider spells it. Bedrock serves these models through
    /// inference profiles: EU and US ones keep photos in that geography, `global` works elsewhere.
    pub fn provider_model(&self) -> String {
        match self.provider {
            Provider::Anthropic => self.model.clone(),
            Provider::Bedrock => {
                let geography =
                    ["eu", "us"].into_iter().find(|g| self.region.starts_with(g)).unwrap_or("global");
                // Haiku 4.5 is from before Bedrock dropped dates and versions from its ids.
                let version = if self.model == "claude-haiku-4-5" { "-20251001-v1:0" } else { "" };
                format!("{geography}.anthropic.{}{version}", self.model)
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn off_by_default_then_saved() {
        let dir = tempfile::tempdir().unwrap();
        let settings = Settings::load(dir.path());
        assert!(!settings.enabled);
        assert_eq!((settings.provider, settings.model.as_str()), (Provider::Anthropic, "claude-opus-5-5"));
        let settings = Settings {
            enabled: true,
            provider: Provider::Bedrock,
            region: "eu-west-1".into(),
            model: "claude-haiku-5-5".into(),
            send_tags: false,
        };
        settings.save(dir.path()).unwrap();
        assert_eq!(Settings::load(dir.path()), settings);
    }

    #[test]
    fn settings_saved_before_bedrock_keep_working() {
        let old: Settings =
            serde_json::from_str(r#"{"enabled":true,"model":"claude-haiku-5-5","sendTags":false}"#).unwrap();
        assert!(old.enabled);
        assert_eq!(old.url().unwrap(), "https://api.anthropic.com/v1/messages");
        assert_eq!(old.provider_model(), "claude-haiku-5-5");
    }

    #[test]
    fn bedrock_has_its_own_host_and_model_ids() {
        let bedrock = |region: &str| Settings {
            provider: Provider::Bedrock,
            region: region.into(),
            ..Default::default()
        };
        let settings = bedrock("eu-west-1");
        assert_eq!(
            settings.url().unwrap(),
            "https://bedrock-runtime.eu-west-1.amazonaws.com/anthropic/v1/messages"
        );
        assert_eq!(settings.provider_model(), "eu.anthropic.claude-opus-5-5");
        let haiku = Settings { model: "claude-haiku-4-5".into(), ..bedrock("eu-west-2") };
        assert_eq!(haiku.provider_model(), "eu.anthropic.claude-haiku-4-5-20251001-v1:0");
        assert_eq!(bedrock("ap-south-1").provider_model(), "global.anthropic.claude-opus-5-5");
        for region in ["", "evil.com/#", "us-east-1.evil.com", "x@evil"] {
            assert!(bedrock(region).url().is_err(), "{region}");
        }
    }
}
