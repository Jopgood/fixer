//! API keys live in the login Keychain, one per provider for the whole Mac, so one
//! provider's key is never sent to the other. A key is never written to a file or sent
//! to the page.

use super::Provider;
use crate::error::Result;

const SERVICE: &str = "photos.fixer.app";

fn account(provider: Provider) -> &'static str {
    match provider {
        Provider::Anthropic => "anthropic-api-key",
        Provider::Bedrock => "bedrock-api-key",
    }
}

#[cfg(target_os = "macos")]
pub fn key(provider: Provider) -> Option<String> {
    let bytes = security_framework::passwords::get_generic_password(SERVICE, account(provider)).ok()?;
    String::from_utf8(bytes).ok().filter(|key| !key.is_empty())
}

/// An empty key removes it.
#[cfg(target_os = "macos")]
pub fn set_key(provider: Provider, key: &str) -> Result<()> {
    use crate::error::Error;
    use security_framework::passwords;

    let key = key.trim();
    if key.is_empty() {
        // Nothing saved is as good as removed.
        let _ = passwords::delete_generic_password(SERVICE, account(provider));
        return Ok(());
    }
    passwords::set_generic_password(SERVICE, account(provider), key.as_bytes())
        .map_err(|e| Error::Ai(e.to_string()))
}

#[cfg(not(target_os = "macos"))]
pub fn key(provider: Provider) -> Option<String> {
    let _ = (SERVICE, account(provider));
    None
}

#[cfg(not(target_os = "macos"))]
pub fn set_key(_provider: Provider, _key: &str) -> Result<()> {
    Err(crate::error::Error::Unsupported)
}
