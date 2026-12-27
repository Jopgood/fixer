use crate::error::{Error, Result};
use crate::http::STALLED;
use serde_json::Value;
use std::time::Duration;

const API_VERSION: &str = "2026-10-21";
/// Tries after the first, for rate limits, server errors and dropped connections.
const RETRIES: u32 = 3;
/// The answer comes all at once, so the connection is quiet for as long as Claude works.
const ANSWER_LIMIT: Duration = Duration::from_secs(180);
/// Asked to wait longer than this many seconds, the call fails instead.
const LONGEST_WAIT: u64 = 60;

pub fn client() -> Result<reqwest::Client> {
    client_with(ANSWER_LIMIT)
}

fn client_with(limit: Duration) -> Result<reqwest::Client> {
    reqwest::Client::builder()
        .connect_timeout(STALLED)
        .timeout(limit)
        .build()
        .map_err(|e| Error::Ai(format!("Couldn't get ready to ask Claude: {e}")))
}

/// Not retried: Claude may have done the work, and trying again would pay for it twice.
fn took_too_long(e: &reqwest::Error) -> bool {
    e.is_timeout() && !e.is_connect()
}

fn too_slow() -> Error {
    Error::Ai("Claude took too long to answer. Try again.".into())
}

/// One call, retried with growing waits; a rate limit's `retry-after` is honoured.
pub async fn call(client: &reqwest::Client, url: &str, key: &str, body: &Value) -> Result<Value> {
    let mut wait = 2;
    let mut attempt = 0;
    loop {
        let retry = attempt < RETRIES;
        attempt += 1;
        let response = match client
            .post(url)
            .header("x-api-key", key)
            .header("anthropic-version", API_VERSION)
            .json(body)
            .send()
            .await
        {
            Ok(response) => response,
            Err(e) if took_too_long(&e) => return Err(too_slow()),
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
        let json: Value = match response.json().await {
            Err(e) if took_too_long(&e) => return Err(too_slow()),
            json => json.unwrap_or_default(),
        };
        if status.is_success() {
            return Ok(json);
        }
        let pause = retry_after.unwrap_or(wait);
        if (status.as_u16() == 429 || status.is_server_error()) && retry && pause <= LONGEST_WAIT {
            tokio::time::sleep(Duration::from_secs(pause)).await;
            wait *= 2;
            continue;
        }
        let details = json["error"]["message"].as_str().unwrap_or("no details");
        return Err(Error::Ai(match status.as_u16() {
            401 | 403 => format!("The API key was refused ({details}). Check it in Settings."),
            _ => format!("Claude returned an error ({status}): {details}"),
        }));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Read, Write};
    use std::net::TcpListener;

    /// Ask a server that sends `opening` and then goes quiet with the connection open.
    /// It takes one connection, so a second try would fail as unreachable instead.
    fn ask_silent_server(opening: &'static str) -> String {
        let server = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", server.local_addr().unwrap());
        std::thread::spawn(move || {
            let (mut stream, _) = server.accept().unwrap();
            drop(server);
            assert!(stream.read(&mut [0; 4096]).unwrap() > 0);
            stream.write_all(opening.as_bytes()).unwrap();
            // Waits here, holding the connection open, until the client hangs up.
            let _ = stream.read_to_end(&mut Vec::new());
        });
        let client = client_with(Duration::from_millis(300)).unwrap();
        let answer = call(&client, &url, "key", &Value::Null);
        tauri::async_runtime::block_on(answer).unwrap_err().to_string()
    }

    #[test]
    fn gives_up_when_claude_never_answers() {
        assert!(ask_silent_server("").contains("took too long"));
    }

    #[test]
    fn gives_up_when_an_answer_stops_partway() {
        let opening = "HTTP/1.1 200 OK\r\ncontent-length: 100\r\n\r\n{";
        assert!(ask_silent_server(opening).contains("took too long"));
    }

    #[test]
    fn gives_up_when_told_to_wait_too_long() {
        let opening = "HTTP/1.1 429 Too Many Requests\r\nretry-after: 61\r\ncontent-length: 2\r\n\r\n{}";
        assert!(ask_silent_server(opening).contains("429"));
    }
}
