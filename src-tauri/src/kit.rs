//! Your kit lists: film stocks, cameras and lenses, in `.fixer/kit.json` so every Mac that
//! opens the vault sees them. Until you change anything, the list is the built-in stocks.

use crate::vault::{self, FIXER_DIR};
use crate::{Res, err};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Stock {
    pub maker: String,
    pub name: String,
    /// `Colour negative`, `B&W` or `Slide`.
    pub kind: String,
    pub iso: u32,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Gear {
    pub maker: String,
    pub model: String,
    #[serde(default)]
    pub nickname: String,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Kit {
    pub stocks: Vec<Stock>,
    pub cameras: Vec<Gear>,
    pub lenses: Vec<Gear>,
}

const SEED: &[(&str, &str, &str, u32)] = &[
    ("Kodak", "Portra 160", "Colour negative", 160),
    ("Kodak", "Portra 400", "Colour negative", 400),
    ("Kodak", "Portra 800", "Colour negative", 800),
    ("Kodak", "Ektar 100", "Colour negative", 100),
    ("Kodak", "Gold 200", "Colour negative", 200),
    ("Kodak", "UltraMax 400", "Colour negative", 400),
    ("Kodak", "ColorPlus 200", "Colour negative", 200),
    ("Kodak", "Ektachrome E100", "Slide", 100),
    ("Kodak", "Tri-X 400", "B&W", 400),
    ("Kodak", "T-Max 100", "B&W", 100),
    ("Kodak", "T-Max 400", "B&W", 400),
    ("Kodak", "T-Max P3200", "B&W", 3200),
    ("Ilford", "HP5 Plus", "B&W", 400),
    ("Ilford", "FP4 Plus", "B&W", 125),
    ("Ilford", "Delta 100", "B&W", 100),
    ("Ilford", "Delta 400", "B&W", 400),
    ("Ilford", "Delta 3200", "B&W", 3200),
    ("Ilford", "Pan F Plus", "B&W", 50),
    ("Ilford", "XP2 Super", "B&W", 400),
    ("Kentmere", "Pan 400", "B&W", 400),
    ("Fujifilm", "Velvia 50", "Slide", 50),
    ("Fujifilm", "Velvia 100", "Slide", 100),
    ("Fujifilm", "Provia 100F", "Slide", 100),
    ("Fujifilm", "Acros 100 II", "B&W", 100),
    ("Fujifilm", "Fujicolor 200", "Colour negative", 200),
    ("Fujifilm", "Superia X-TRA 400", "Colour negative", 400),
    ("CineStill", "800T", "Colour negative", 800),
    ("CineStill", "400D", "Colour negative", 400),
    ("CineStill", "50D", "Colour negative", 50),
    ("Lomography", "Color Negative 400", "Colour negative", 400),
    ("Lomography", "Color Negative 800", "Colour negative", 800),
    ("Foma", "Fomapan 100", "B&W", 100),
    ("Foma", "Fomapan 400", "B&W", 400),
    ("Harman", "Phoenix 200", "Colour negative", 200),
];

fn path(vault: &Path) -> PathBuf {
    vault.join(FIXER_DIR).join("kit.json")
}

pub fn load(vault: &Path) -> Res<Kit> {
    match std::fs::read(path(vault)) {
        Ok(b) => serde_json::from_slice(&b).map_err(err),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Kit {
            stocks: SEED
                .iter()
                .map(|&(maker, name, kind, iso)| Stock {
                    maker: maker.into(),
                    name: name.into(),
                    kind: kind.into(),
                    iso,
                })
                .collect(),
            ..Default::default()
        }),
        Err(e) => Err(err(e)),
    }
}

/// Saves the whole list, built-in stocks included, so removing one sticks.
pub fn save(vault: &Path, kit: &Kit) -> Res<()> {
    vault::write_atomic(&path(vault), &serde_json::to_vec_pretty(kit).unwrap())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn seeded_then_saved() {
        let tmp = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(tmp.path().join(FIXER_DIR)).unwrap();
        let mut kit = load(tmp.path()).unwrap();
        assert!(kit.stocks.iter().any(|s| s.name == "Portra 400" && s.iso == 400));
        kit.stocks.retain(|s| s.maker != "Kodak");
        kit.cameras.push(Gear { maker: "Nikon".into(), model: "FM2".into(), nickname: String::new() });
        save(tmp.path(), &kit).unwrap();
        assert_eq!(load(tmp.path()).unwrap(), kit);
    }
}
