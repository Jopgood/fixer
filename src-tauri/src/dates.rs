//! Dates as people know them: `2026`, `2026-08` or `2026-08-14`, and for a single frame
//! optionally a time. Stored as written, so the precision isn't invented.

use crate::error::{Error, Result};
use crate::vault::roll::Roll;
use crate::vault::sidecar::Sidecar;
use rusqlite::types::{FromSql, FromSqlError, FromSqlResult, ValueRef};
use serde::Serialize;

/// A roll's or collection's date: `YYYY`, `YYYY-MM`, `YYYY-MM-DD`, or empty for unknown.
pub fn check_partial(date: &str) -> Result<()> {
    if is_valid(date, false) {
        Ok(())
    } else {
        Err(Error::invalid(format!("“{date}” is not a date. Use 2026, 2026-08 or 2026-08-14.")))
    }
}

/// A frame's date, which may also have a time: `YYYY-MM-DDTHH:MM`.
pub fn check_with_time(date: &str) -> Result<()> {
    if is_valid(date, true) {
        Ok(())
    } else {
        Err(Error::invalid(format!("“{date}” is not a date. Use 2026-08-14 or 2026-08-14T10:30.")))
    }
}

fn is_valid(date: &str, with_time: bool) -> bool {
    // Pad to a full timestamp so chrono checks the month and day really exist.
    let full = match date.len() {
        0 => return true,
        4 => format!("{date}-01-01T00:00"),
        7 => format!("{date}-01T00:00"),
        10 => format!("{date}T00:00"),
        16 if with_time => date.to_string(),
        _ => return false,
    };
    chrono::NaiveDateTime::parse_from_str(&full, "%Y-%m-%dT%H:%M").is_ok()
}

/// Now, in UTC, as written into sidecars: `2026-12-16T14:02:11Z`.
pub fn timestamp() -> String {
    chrono::Utc::now().format("%Y-%m-%dT%H:%M:%SZ").to_string()
}

/// Today in local time, `2026-12-16`.
pub fn today() -> String {
    chrono::Local::now().format("%Y-%m-%d").to_string()
}

/// Where a photo's shot date came from.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum DateSource {
    /// Set on the frame itself.
    Frame,
    /// Inherited from its roll.
    Roll,
    /// The camera's EXIF date (digital photos only).
    Exif,
    Unknown,
}

impl DateSource {
    pub fn as_str(self) -> &'static str {
        match self {
            DateSource::Frame => "frame",
            DateSource::Roll => "roll",
            DateSource::Exif => "exif",
            DateSource::Unknown => "unknown",
        }
    }
}

impl FromSql for DateSource {
    fn column_result(value: ValueRef<'_>) -> FromSqlResult<Self> {
        match value.as_str()? {
            "frame" => Ok(DateSource::Frame),
            "roll" => Ok(DateSource::Roll),
            "exif" => Ok(DateSource::Exif),
            "unknown" => Ok(DateSource::Unknown),
            _ => Err(FromSqlError::InvalidType),
        }
    }
}

/// A photo's effective shot date, and where it came from. A scanner stamps the scan
/// date in EXIF, so frames on a roll never take their date from EXIF.
pub fn shot_date(sidecar: &Sidecar, roll: Option<&Roll>, exif: Option<&str>) -> (Option<String>, DateSource) {
    if !sidecar.shot_date.is_empty() {
        return (Some(sidecar.shot_date.clone()), DateSource::Frame);
    }
    if !sidecar.roll_id.is_empty() {
        return match roll.filter(|r| !r.shot_from.is_empty()) {
            Some(r) => (Some(r.shot_from.clone()), DateSource::Roll),
            None => (None, DateSource::Unknown),
        };
    }
    match exif {
        Some(date) => (Some(date.to_string()), DateSource::Exif),
        None => (None, DateSource::Unknown),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn partial_dates() {
        for ok in ["", "2026", "2026-08", "2026-08-14"] {
            assert!(check_partial(ok).is_ok(), "{ok}");
        }
        for bad in ["26", "2026-8", "2026-13", "2026-02-30", "August", "2026-08-14T10:30"] {
            assert!(check_partial(bad).is_err(), "{bad}");
        }
        assert!(check_with_time("2026-08-14T10:30").is_ok());
        assert!(check_with_time("2026-08-14T25:30").is_err());
    }

    #[test]
    fn shot_date_sources() {
        let roll = Roll { shot_from: "2026-08".into(), ..Default::default() };
        let digital = Sidecar::default();
        let frame = Sidecar { roll_id: "r".into(), ..Default::default() };
        let exif = Some("2026-12-02T10:00:00");

        assert_eq!(shot_date(&digital, None, exif), (exif.map(Into::into), DateSource::Exif));
        assert_eq!(shot_date(&digital, None, None), (None, DateSource::Unknown));
        // On a roll, the scan's EXIF date is ignored.
        assert_eq!(shot_date(&frame, Some(&roll), exif), (Some("2026-08".into()), DateSource::Roll));
        assert_eq!(shot_date(&frame, Some(&Roll::default()), exif), (None, DateSource::Unknown));
        // A date set on the frame wins.
        let set = Sidecar { shot_date: "2026-08-14".into(), ..frame };
        assert_eq!(shot_date(&set, Some(&roll), exif), (Some("2026-08-14".into()), DateSource::Frame));
    }
}
