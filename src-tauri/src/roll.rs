//! Film rolls. A roll's details live in `.fixer/rolls/<id>.json`; each frame's sidecar
//! points to it with `fixer:RollID`. Frames inherit the roll's fields unless they override them.

use crate::index::Index;
use crate::sidecar::{self, Sidecar};
use crate::vault::{self, FIXER_DIR, Kind};
use crate::{Res, err, media};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Roll {
    pub id: String,
    /// Display name; starts as the lab folder's name (e.g. `00022673`).
    pub name: String,
    /// Vault-relative folder the frames were imported into. Never renamed.
    pub folder: String,
    pub stock: String,
    pub format: String,
    pub camera: String,
    pub lens: String,
    pub iso: Option<u32>,
    /// Stops: 1 is pushed one stop, -1 pulled one.
    pub push: i32,
    /// `YYYY`, `YYYY-MM` or `YYYY-MM-DD`; empty when unknown.
    pub shot_from: String,
    pub shot_to: String,
    pub lab: String,
    pub developed: String,
    pub scanned: String,
    /// Text of the lab's info files (e.g. `Info_HD.txt`), kept as delivered.
    pub lab_info: String,
    pub notes: String,
}

fn dir(vault: &Path) -> PathBuf {
    vault.join(FIXER_DIR).join("rolls")
}

pub fn save(vault: &Path, r: &Roll) -> Res<()> {
    // The id becomes a file name, so it must be one of ours.
    if uuid::Uuid::parse_str(&r.id).is_err() {
        return Err("Not a roll id.".into());
    }
    for d in [&r.shot_from, &r.shot_to, &r.developed, &r.scanned] {
        if !valid_date(d, false) {
            return Err(format!("“{d}” is not a date. Use 2026, 2026-08 or 2026-08-14."));
        }
    }
    fs::create_dir_all(dir(vault)).map_err(err)?;
    vault::write_atomic(&dir(vault).join(format!("{}.json", r.id)), &serde_json::to_vec_pretty(r).unwrap())
}

pub fn load(vault: &Path, id: &str) -> Res<Option<Roll>> {
    if uuid::Uuid::parse_str(id).is_err() {
        return Ok(None);
    }
    match fs::read(dir(vault).join(format!("{id}.json"))) {
        Ok(b) => serde_json::from_slice(&b).map(Some).map_err(err),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(err(e)),
    }
}

pub fn load_all(vault: &Path) -> Res<HashMap<String, Roll>> {
    let mut out = HashMap::new();
    let Ok(entries) = fs::read_dir(dir(vault)) else { return Ok(out) };
    for e in entries {
        let p = e.map_err(err)?.path();
        if p.extension().is_some_and(|x| x == "json") {
            // ponytail: a broken roll file is skipped, not fatal; surface it in the UI if it ever happens.
            match fs::read(&p).map_err(err).and_then(|b| serde_json::from_slice::<Roll>(&b).map_err(err)) {
                Ok(r) => drop(out.insert(r.id.clone(), r)),
                Err(e) => eprintln!("{}: {e}", p.display()),
            }
        }
    }
    Ok(out)
}

/// Accepts `YYYY`, `YYYY-MM`, `YYYY-MM-DD`, and with `time`, `YYYY-MM-DDTHH:MM`. Empty is fine.
pub fn valid_date(s: &str, time: bool) -> bool {
    let full = match s.len() {
        0 => return true,
        4 => format!("{s}-01-01T00:00"),
        7 => format!("{s}-01T00:00"),
        10 => format!("{s}T00:00"),
        16 if time => s.to_string(),
        _ => return false,
    };
    chrono::NaiveDateTime::parse_from_str(&full, "%Y-%m-%dT%H:%M").is_ok()
}

/// London Film Lab style order numbers: `00022673`.
pub fn is_lab_folder(name: &str) -> bool {
    name.len() >= 5 && name.bytes().all(|b| b.is_ascii_digit())
}

/// A folder of lab scans: named with an order number (London Film Lab `00022673/`) or
/// holding a Noritsu `Info_HD.txt` (Labyrinth).
pub fn is_lab_dir(dir: &Path) -> bool {
    dir.file_name().is_some_and(|n| is_lab_folder(&n.to_string_lossy())) || dir.join("Info_HD.txt").is_file()
}

/// A new roll's name. Labyrinth numbers each delivery's rolls from 1 (`JamesH_120326-35/00000001/`),
/// so those take their delivery's name: `JamesH_120326-35 #1`.
pub fn lab_name(dir: &Path) -> String {
    let name = dir.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let parent = dir.parent().and_then(|p| p.file_name()).map(|n| n.to_string_lossy().into_owned());
    match (dir.join("Info_HD.txt").is_file() && is_lab_folder(&name), parent, name.parse::<u64>()) {
        (true, Some(parent), Ok(n)) => format!("{parent} #{n}"),
        _ => name,
    }
}

/// `DATE=20260312` in a Noritsu `Info_HD.txt` is the scan date.
fn info_date(info: &str) -> Option<String> {
    let d = info.lines().find_map(|l| l.trim().strip_prefix("DATE="))?;
    (d.len() == 8 && d.bytes().all(|b| b.is_ascii_digit()))
        .then(|| format!("{}-{}-{}", &d[..4], &d[4..6], &d[6..]))
}

/// `000226730012.jpg` on roll `00022673` is frame 12; any other name gives `None`.
pub fn frame_number(roll_name: &str, file_name: &str) -> Option<u32> {
    let stem = Path::new(file_name).file_stem()?.to_str()?;
    let rest = stem.strip_prefix(roll_name)?;
    if rest.is_empty() || rest.len() > 4 || !rest.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    rest.parse().ok()
}

/// A frame's effective shot date and where it came from: `frame`, `roll`, `exif` or `unknown`.
/// Lab scans carry the scan date in EXIF, so frames on a roll never take their date from EXIF.
pub fn shot_date(sc: &Sidecar, roll: Option<&Roll>, exif: Option<&str>) -> (Option<String>, &'static str) {
    if !sc.shot_date.is_empty() {
        return (Some(sc.shot_date.clone()), "frame");
    }
    if !sc.roll_id.is_empty() {
        return match roll.filter(|r| !r.shot_from.is_empty()) {
            Some(r) => (Some(r.shot_from.clone()), "roll"),
            None => (None, "unknown"),
        };
    }
    match exif {
        Some(d) => (Some(d.to_string()), "exif"),
        None => (None, "unknown"),
    }
}

/// Make `folder` (vault-relative) a roll: write the roll file, then point every photo
/// directly inside it at the roll and number the frames.
pub fn make(vault: &Path, index: &Index, folder: &str, name: &str, lab_info: String) -> Res<Roll> {
    let mut photos: Vec<PathBuf> = fs::read_dir(vault.join(folder))
        .map_err(err)?
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| {
            p.is_file()
                && vault::kind(p) == Kind::Photo
                && !p.file_name().unwrap().to_string_lossy().starts_with('.')
        })
        .collect();
    photos.sort();
    if photos.is_empty() {
        return Err("That folder has no photos.".into());
    }
    let mut scs = Vec::new();
    for p in &photos {
        let sc = sidecar::read_or_new(p)?;
        if !sc.roll_id.is_empty() {
            return Err(format!("{} is already on a roll.", p.display()));
        }
        scs.push(sc);
    }
    // Lab file names carry the frame number; if any don't, number them all by name order.
    let numbers: Option<Vec<u32>> =
        photos.iter().map(|p| frame_number(name, &p.file_name().unwrap().to_string_lossy())).collect();

    let roll = Roll {
        id: uuid::Uuid::new_v4().to_string(),
        name: name.to_string(),
        folder: folder.to_string(),
        // The lab's own record of the scan date wins; otherwise the scans' EXIF date is when they were scanned.
        scanned: info_date(&lab_info).unwrap_or_else(|| {
            photos
                .iter()
                .filter_map(|p| media::read(p).ok()?.captured_at.map(|d| d[..10].to_string()))
                .min()
                .unwrap_or_default()
        }),
        // ponytail: only 35mm (`135F`) seen so far; add 120 once a medium-format Info_HD.txt turns up.
        format: if lab_info.contains(",135F,") { "35mm".into() } else { String::new() },
        lab_info,
        ..Default::default()
    };
    // Roll file first: a crash leaves an empty roll, never frames pointing at nothing.
    save(vault, &roll)?;
    for (i, (p, mut sc)) in photos.iter().zip(scs).enumerate() {
        sc.roll_id = roll.id.clone();
        sc.frame_number = Some(numbers.as_ref().map_or(i as u32 + 1, |n| n[i]));
        sidecar::write(p, &sc)?;
        index.reindex(vault, p)?;
    }
    Ok(roll)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dates_and_frame_numbers() {
        for ok in ["", "2026", "2026-08", "2026-08-14"] {
            assert!(valid_date(ok, false), "{ok}");
        }
        for bad in ["26", "2026-8", "2026-13", "2026-02-30", "August", "2026-08-14T10:30"] {
            assert!(!valid_date(bad, false), "{bad}");
        }
        assert!(valid_date("2026-08-14T10:30", true));

        assert!(is_lab_folder("00022673") && !is_lab_folder("Holiday") && !is_lab_folder("2026"));
        assert_eq!(frame_number("00022673", "000226730012.jpg"), Some(12));
        assert_eq!(frame_number("00022673", "000226730001.JPG"), Some(1));
        assert_eq!(frame_number("00022673", "IMG_0012.jpg"), None);
        assert_eq!(frame_number("00022673", "00022673.jpg"), None);
        assert_eq!(frame_number("00022673", "00022673_HD.jpg"), None);
    }

    #[test]
    fn shot_date_sources() {
        let roll = Roll { shot_from: "2026-08".into(), ..Default::default() };
        let digital = Sidecar::default();
        let frame = Sidecar { roll_id: "r".into(), ..Default::default() };
        let exif = Some("2026-12-02T10:00:00");

        assert_eq!(shot_date(&digital, None, exif), (exif.map(Into::into), "exif"));
        assert_eq!(shot_date(&digital, None, None), (None, "unknown"));
        // On a roll, the scan's EXIF date is ignored.
        assert_eq!(shot_date(&frame, Some(&roll), exif), (Some("2026-08".into()), "roll"));
        assert_eq!(shot_date(&frame, Some(&Roll::default()), exif), (None, "unknown"));
        // A date set on the frame wins.
        let set = Sidecar { shot_date: "2026-08-14".into(), ..frame };
        assert_eq!(shot_date(&set, Some(&roll), exif), (Some("2026-08-14".into()), "frame"));
    }

    #[test]
    fn roll_files_round_trip() {
        let tmp = tempfile::tempdir().unwrap();
        let v = tmp.path();
        assert!(load_all(v).unwrap().is_empty());
        let r = Roll {
            id: uuid::Uuid::new_v4().to_string(),
            name: "00022673".into(),
            stock: "Kodak Portra 400".into(),
            iso: Some(400),
            shot_from: "2026-08".into(),
            ..Default::default()
        };
        save(v, &r).unwrap();
        assert_eq!(load(v, &r.id).unwrap(), Some(r.clone()));
        assert_eq!(load_all(v).unwrap().get(&r.id), Some(&r));

        assert!(save(v, &Roll { id: "../../evil".into(), ..r.clone() }).is_err());
        assert!(save(v, &Roll { shot_from: "Aug".into(), ..r.clone() }).is_err());
        assert_eq!(load(v, "../vault").unwrap(), None);
    }
}
