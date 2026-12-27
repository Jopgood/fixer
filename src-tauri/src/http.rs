use std::time::Duration;

/// A download that goes quiet for this long has failed.
pub const STALLED: Duration = Duration::from_secs(30);
