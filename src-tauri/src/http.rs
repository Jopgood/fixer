use std::time::Duration;

/// The longest wait to connect, or for a download to send more.
pub const STALLED: Duration = Duration::from_secs(30);
