//! API keys live in the login Keychain, one per provider, never in a file or the page.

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

/// Whether a key is saved, without reading it: macOS asks the person before an app
/// reads a secret, and asks again after every rebuild of the app.
#[cfg(target_os = "macos")]
pub fn has_key(provider: Provider) -> bool {
    use security_framework::item::{ItemClass, ItemSearchOptions};
    ItemSearchOptions::new()
        .class(ItemClass::generic_password())
        .service(SERVICE)
        .account(account(provider))
        .load_attributes(true)
        .search()
        .is_ok_and(|found| !found.is_empty())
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
pub fn has_key(provider: Provider) -> bool {
    key(provider).is_some()
}

#[cfg(not(target_os = "macos"))]
pub fn set_key(_provider: Provider, _key: &str) -> Result<()> {
    Err(crate::error::Error::Unsupported)
}
