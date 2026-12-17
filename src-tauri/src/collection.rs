//! Collections: hand-picked groups of photos (a shoot, a trip, an event, a project).
//! The definition lives in `.fixer/collections/<id>.json`; membership lives in each
//! photo's sidecar (`fixer:Collections`), so both survive an index rebuild.

use crate::vault::{self, FIXER_DIR};
use crate::{Res, err};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Collection {
    pub id: String,
    pub name: String,
    /// `shoot`, `trip`, `event` or `project`.
    pub kind: String,
    /// `YYYY`, `YYYY-MM` or `YYYY-MM-DD`; empty when unknown.
    pub from: String,
    pub to: String,
    pub place: String,
}

fn dir(vault: &Path) -> PathBuf {
    vault.join(FIXER_DIR).join("collections")
}

/// Saves `c`; a new collection (empty id) gets one. Returns the saved collection.
pub fn save(vault: &Path, mut c: Collection) -> Res<Collection> {
    if c.id.is_empty() {
        c.id = uuid::Uuid::new_v4().to_string();
    } else if uuid::Uuid::parse_str(&c.id).is_err() {
        return Err("Not a collection id.".into()); // the id becomes a file name
    }
    c.name = c.name.trim().into();
    if c.name.is_empty() {
        return Err("A collection needs a name.".into());
    }
    for d in [&c.from, &c.to] {
        if !crate::roll::valid_date(d, false) {
            return Err(format!("“{d}” is not a date. Use 2026, 2026-08 or 2026-08-14."));
        }
    }
    fs::create_dir_all(dir(vault)).map_err(err)?;
    vault::write_atomic(&dir(vault).join(format!("{}.json", c.id)), &serde_json::to_vec_pretty(&c).unwrap())?;
    Ok(c)
}

pub fn load_all(vault: &Path) -> Res<Vec<Collection>> {
    let mut out = Vec::new();
    let Ok(entries) = fs::read_dir(dir(vault)) else { return Ok(out) };
    for e in entries {
        let p = e.map_err(err)?.path();
        if p.extension().is_some_and(|x| x == "json") {
            // ponytail: a broken file is skipped, like rolls.
            match fs::read(&p).map_err(err).and_then(|b| serde_json::from_slice::<Collection>(&b).map_err(err)) {
                Ok(c) => out.push(c),
                Err(e) => eprintln!("{}: {e}", p.display()),
            }
        }
    }
    out.sort_by(|a, b| b.from.cmp(&a.from).then_with(|| a.name.cmp(&b.name)));
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn save_and_load() {
        let dir = tempfile::tempdir().unwrap();
        let c = save(dir.path(), Collection { name: " Lisbon ".into(), kind: "trip".into(), from: "2026-05".into(), ..Default::default() }).unwrap();
        assert_eq!(c.name, "Lisbon");
        assert!(uuid::Uuid::parse_str(&c.id).is_ok());
        assert_eq!(load_all(dir.path()).unwrap(), vec![c.clone()]);
        assert!(save(dir.path(), Collection { name: "".into(), ..Default::default() }).is_err());
        assert!(save(dir.path(), Collection { id: "../x".into(), name: "x".into(), ..Default::default() }).is_err());
        assert!(save(dir.path(), Collection { name: "x".into(), from: "May".into(), ..Default::default() }).is_err());
    }
}
