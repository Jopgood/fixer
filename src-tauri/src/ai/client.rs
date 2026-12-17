//! Talking to the Messages API.

use crate::error::{Error, Result};
use serde_json::Value;
use std::time::Duration;

const URL: &str = "https://api.anthropic.com/v1/messages";
const API_VERSION: &str = "2026-10-21";
/// Tries after the first, for rate limits, server errors and dropped connections.
const RETRIES: u32 = 3;

/// One call, retried with growing waits; a rate limit's `retry-after` is honoured.
pub async fn call(client: &reqwest::Client, key: &str, body: &Value) -> Result<Value> {
    let mut wait = 2;
    let mut attempt = 0;
    loop {
        let retry = attempt < RETRIES;
        attempt += 1;
        let response = match client
            .post(URL)
            .header("x-api-key", key)
            .header("anthropic-version", API_VERSION)
            .json(body)
            .send()
            .await
        {
            Ok(response) => response,
            Err(e) if retry => {
                eprintln!("claude: {e}");
                tokio::time::sleep(Duration::from_secs(wait)).await;
                wait *= 2;
                continue;
            }
            Err(_) => return Err(Error::Ai("Couldn't reach Claude. Check your internet connection.".into())),
        };
        let status = response.status();
        let retry_after =
            response.headers().get("retry-after").and_then(|v| v.to_str().ok()?.parse::<u64>().ok());
        let json: Value = response.json().await.unwrap_or_default();
        if status.is_success() {
            return Ok(json);
        }
        if (status.as_u16() == 429 || status.is_server_error()) && retry {
            tokio::time::sleep(Duration::from_secs(retry_after.unwrap_or(wait))).await;
            wait *= 2;
            continue;
        }
        let details = json["error"]["message"].as_str().unwrap_or("no details");
        return Err(Error::Ai(match status.as_u16() {
            401 => format!("The API key was refused ({details}). Check it in AI settings."),
            _ => format!("Claude returned an error ({status}): {details}"),
        }));
    }
}
