//! The Anthropic API key lives in the login Keychain, one for the whole Mac. It is
//! never written to a file or sent to the page.

use crate::error::Result;

const SERVICE: &str = "photos.fixer.app";
const ACCOUNT: &str = "anthropic-api-key";

#[cfg(target_os = "macos")]
pub fn key() -> Option<String> {
    let bytes = security_framework::passwords::get_generic_password(SERVICE, ACCOUNT).ok()?;
    String::from_utf8(bytes).ok().filter(|key| !key.is_empty())
}

/// An empty key removes it.
#[cfg(target_os = "macos")]
pub fn set_key(key: &str) -> Result<()> {
    use crate::error::Error;
    use security_framework::passwords;

    let key = key.trim();
    if key.is_empty() {
        // Nothing saved is as good as removed.
        let _ = passwords::delete_generic_password(SERVICE, ACCOUNT);
        return Ok(());
    }
    passwords::set_generic_password(SERVICE, ACCOUNT, key.as_bytes()).map_err(|e| Error::Ai(e.to_string()))
}

#[cfg(not(target_os = "macos"))]
pub fn key() -> Option<String> {
    let _ = (SERVICE, ACCOUNT);
    None
}

#[cfg(not(target_os = "macos"))]
pub fn set_key(_key: &str) -> Result<()> {
    Err(crate::error::Error::Unsupported)
}
