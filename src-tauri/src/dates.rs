//! Dates as people know them: `2026`, `2026-08` or `2026-08-14`, and for a single photo
//! optionally a time. Stored as written, so the precision isn't invented.

use crate::error::{Error, Result};
use crate::vault::sidecar::Sidecar;
use rusqlite::types::{FromSql, FromSqlError, FromSqlResult, ValueRef};
use serde::Serialize;

/// A collection's date: `YYYY`, `YYYY-MM`, `YYYY-MM-DD`, or empty for unknown.
pub fn check_partial(date: &str) -> Result<()> {
    if is_valid(date, false) {
        Ok(())
    } else {
        Err(Error::invalid(format!("“{date}” is not a date. Use 2026, 2026-08 or 2026-08-14.")))
    }
}

/// A photo's date, which may also have a time: `YYYY-MM-DDTHH:MM`.
pub fn check_with_time(date: &str) -> Result<()> {
    if is_valid(date, true) {
        Ok(())
    } else {
        Err(Error::invalid(format!("“{date}” is not a date. Use 2026-08-14 or 2026-08-14T10:30.")))
    }
}

/// Whether a photo was taken between `from` and `to`, either of which can be empty. Both ends
/// are included whole: up to `2026-12-26` means until midnight. A photo with no date is only
/// in a range with no ends.
pub fn in_range(taken: Option<&str>, from: &str, to: &str) -> bool {
    if from.is_empty() && to.is_empty() {
        return true;
    }
    taken.is_some_and(|taken| {
        let until = taken.get(..to.len()).unwrap_or(taken);
        taken >= from && (to.is_empty() || until <= to)
    })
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

/// `days` before now, written like `timestamp` so the two sort together. `None` when that is
/// further back than a date can go.
pub fn days_ago(days: u32) -> Option<String> {
    let then = chrono::Utc::now().checked_sub_signed(chrono::Duration::days(days.into()))?;
    Some(then.format("%Y-%m-%dT%H:%M:%SZ").to_string())
}

/// Today in local time, `2026-12-16`.
pub fn today() -> String {
    chrono::Local::now().format("%Y-%m-%d").to_string()
}

/// Where a photo's shot date came from.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum DateSource {
    /// By a person, in the sidecar.
    Set,
    Exif,
    Unknown,
}

impl DateSource {
    pub fn as_str(self) -> &'static str {
        match self {
            DateSource::Set => "set",
            DateSource::Exif => "exif",
            DateSource::Unknown => "unknown",
        }
    }
}

impl FromSql for DateSource {
    fn column_result(value: ValueRef<'_>) -> FromSqlResult<Self> {
        match value.as_str()? {
            "set" => Ok(DateSource::Set),
            "exif" => Ok(DateSource::Exif),
            "unknown" => Ok(DateSource::Unknown),
            _ => Err(FromSqlError::InvalidType),
        }
    }
}

/// A photo's effective shot date, and where it came from.
pub fn shot_date(sidecar: &Sidecar, exif: Option<&str>) -> (Option<String>, DateSource) {
    if !sidecar.shot_date.is_empty() {
        return (Some(sidecar.shot_date.clone()), DateSource::Set);
    }
    if sidecar.on_film() {
        return (None, DateSource::Unknown);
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
    fn ranges_include_both_ends_whole() {
        let taken = Some("2026-12-26T18:30:41");
        for (from, to) in [
            ("", ""),
            ("2026-12-26", "2026-12-26"),
            ("2026-12-26T18:30", "2026-12-26T18:30"),
            ("2026", "2026-12"),
            ("", "2026-12-26T19:00"),
            ("2026-12-24T14:20", ""),
        ] {
            assert!(in_range(taken, from, to), "{from} to {to}");
        }
        for (from, to) in [("2026-12-27", ""), ("2026-12-26T18:31", ""), ("", "2026-12-26T18:29")] {
            assert!(!in_range(taken, from, to), "{from} to {to}");
        }
        assert!(in_range(None, "", "") && !in_range(None, "2026", ""));
    }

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
        let digital = Sidecar::default();
        let film = Sidecar { stock: "Kodak Portra 400".into(), ..Default::default() };
        let from_a_roll = Sidecar { roll_id: "r".into(), ..Default::default() };
        let exif = Some("2026-12-02T10:00:00");

        assert_eq!(shot_date(&digital, exif), (exif.map(Into::into), DateSource::Exif));
        assert_eq!(shot_date(&digital, None), (None, DateSource::Unknown));
        assert_eq!(shot_date(&film, exif), (None, DateSource::Unknown));
        assert_eq!(shot_date(&from_a_roll, exif), (None, DateSource::Unknown));
        let set = Sidecar { shot_date: "2026-08-14".into(), ..film };
        assert_eq!(shot_date(&set, exif), (Some("2026-08-14".into()), DateSource::Set));
    }
}
