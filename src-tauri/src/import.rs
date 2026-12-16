//! Import a folder: copy its photos into the vault under `YYYY/YYYY-MM-DD <folder name>/`,
//! keeping original names and subfolders, verified by BLAKE3. Never imports a file twice.

use crate::index::{Index, Row, rel_path};
use crate::sidecar::{self, Sidecar};
use crate::vault::{self, Kind};
use crate::{Res, err, media, roll};
use serde::Serialize;
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Serialize, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct Report {
    /// Vault-relative folder the photos went into; `None` if nothing was new.
    pub folder: Option<String>,
    pub imported: usize,
    pub duplicates: usize,
    pub videos: usize,
    pub other: usize,
    /// Lab folders that became draft rolls.
    pub rolls: usize,
    pub failed: Vec<String>,
}

pub fn hash_file(path: &Path) -> Res<String> {
    let mut h = blake3::Hasher::new();
    h.update_reader(fs::File::open(path).map_err(err)?).map_err(err)?;
    Ok(format!("blake3:{}", h.finalize().to_hex()))
}

pub fn import(
    vault_root: &Path,
    index: &Index,
    source: &Path,
    progress: impl Fn(usize, usize),
) -> Res<Report> {
    let (v, s) = (vault_root.canonicalize().map_err(err)?, source.canonicalize().map_err(err)?);
    if s.starts_with(&v) || v.starts_with(&s) {
        return Err("Pick a folder outside the vault.".into());
    }

    let mut report = Report::default();
    let mut photos = Vec::new();
    for f in vault::walk(&s)? {
        match vault::kind(&f) {
            Kind::Photo => photos.push(f),
            Kind::Video => report.videos += 1,
            Kind::Other => report.other += 1,
        }
    }
    let total = photos.len() * 2;

    // Pass 1: hash, drop anything already in the vault or earlier in this batch.
    let mut seen = HashSet::new();
    let mut new = Vec::new();
    for (i, f) in photos.into_iter().enumerate() {
        progress(i + 1, total);
        let hash = match hash_file(&f) {
            Ok(h) => h,
            Err(e) => {
                report.failed.push(format!("{}: {e}", f.display()));
                continue;
            }
        };
        if index.has_hash(&hash)? || !seen.insert(hash.clone()) {
            report.duplicates += 1;
            continue;
        }
        let info = media::read(&f).unwrap_or_default();
        new.push((f, hash, info));
    }
    if new.is_empty() {
        progress(total, total);
        return Ok(report);
    }

    // The batch is dated by its earliest capture date, else today.
    let date = new
        .iter()
        .filter_map(|(_, _, i)| i.captured_at.as_deref().map(|d| d[..10].to_string()))
        .min()
        .unwrap_or_else(|| chrono::Local::now().format("%Y-%m-%d").to_string());
    let name = s.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let dir = new_folder(&v.join(&date[..4]), &format!("{date} {name}"));
    report.folder = Some(rel_path(&v, &dir));
    let imported_at = chrono::Utc::now().format("%Y-%m-%dT%H:%M:%SZ").to_string();

    // Lab folders among the new photos become draft rolls once copied.
    let lab_folders: std::collections::BTreeSet<PathBuf> = new
        .iter()
        .map(|(f, _, _)| f.parent().unwrap().to_path_buf())
        .filter(|p| roll::is_lab_dir(p))
        .collect();

    // Pass 2: copy, verify, sidecar, thumbnail, index.
    let done = total - new.len();
    for (i, (f, hash, info)) in new.into_iter().enumerate() {
        progress(done + i + 1, total);
        let dest = dir.join(f.strip_prefix(&s).unwrap());
        let original_filename = f.file_name().unwrap().to_string_lossy().into_owned();
        let res = copy_verified(&f, &dest, &hash).and_then(|_| {
            sidecar::write(
                &dest,
                &Sidecar {
                    hash: hash.clone(),
                    original_filename: original_filename.clone(),
                    imported_at: imported_at.clone(),
                    ..Default::default()
                },
            )?;
            index.ensure_thumb(&dest, &hash);
            let sc =
                Sidecar { hash, original_filename, imported_at: imported_at.clone(), ..Default::default() };
            index.upsert(&Row::new(rel_path(&v, &dest), sc, info, None))
        });
        match res {
            Ok(()) => report.imported += 1,
            Err(e) => report.failed.push(format!("{}: {e}", f.display())),
        }
    }
    for src in lab_folders {
        let folder = rel_path(&v, &dir.join(src.strip_prefix(&s).unwrap()));
        match roll::make(&v, index, &folder, &roll::lab_name(&src), lab_info(&src)) {
            Ok(_) => report.rolls += 1,
            Err(e) => report.failed.push(format!("{folder}: {e}")),
        }
    }
    Ok(report)
}

/// The text of a lab's `.txt` files (e.g. `Info_HD.txt`), kept on the roll as delivered.
fn lab_info(folder: &Path) -> String {
    let mut txts: Vec<PathBuf> = fs::read_dir(folder)
        .into_iter()
        .flatten()
        .filter_map(|e| Some(e.ok()?.path()))
        .filter(|p| p.extension().is_some_and(|x| x.eq_ignore_ascii_case("txt")))
        .collect();
    txts.sort();
    txts.iter()
        .filter_map(|p| {
            Some(format!("{}\n{}", p.file_name()?.to_string_lossy(), fs::read_to_string(p).ok()?))
        })
        .collect::<Vec<_>>()
        .join("\n")
}

/// `base/name`, or `base/name 2`, `base/name 3`… if taken. Existing folders are never reused.
fn new_folder(base: &Path, name: &str) -> PathBuf {
    let mut dir = base.join(name);
    let mut n = 2;
    while dir.exists() {
        dir = base.join(format!("{name} {n}"));
        n += 1;
    }
    dir
}

/// Copy to a hidden temp name, check the copy's hash, then move it into place.
fn copy_verified(src: &Path, dest: &Path, hash: &str) -> Res<()> {
    if dest.exists() {
        return Err(format!("{} already exists", dest.display()));
    }
    fs::create_dir_all(dest.parent().unwrap()).map_err(err)?;
    let tmp = dest.with_file_name(format!(".{}.fixer-partial", dest.file_name().unwrap().to_string_lossy()));
    fs::copy(src, &tmp).map_err(err)?;
    if hash_file(&tmp)? != hash {
        let _ = fs::remove_file(&tmp); // our own partial copy, never a user file
        return Err("copy did not match the original".into());
    }
    fs::rename(&tmp, dest).map_err(err)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::index::Index;

    fn fixtures() -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/source")
    }

    /// A fresh vault, index dir and a copy of the fixture source folder ("Press night").
    fn setup() -> (tempfile::TempDir, PathBuf, PathBuf, PathBuf) {
        let tmp = tempfile::tempdir().unwrap();
        let vault = tmp.path().join("Vault");
        crate::vault::create(&vault).unwrap();
        let source = tmp.path().join("Press night");
        for f in vault::walk(&fixtures()).unwrap() {
            let to = source.join(f.strip_prefix(fixtures()).unwrap());
            fs::create_dir_all(to.parent().unwrap()).unwrap();
            fs::copy(&f, to).unwrap();
        }
        let idx = tmp.path().join("index");
        (tmp, vault, source, idx)
    }

    #[test]
    fn copies_verifies_and_dedupes() {
        let (_tmp, vault, source, idx) = setup();
        let index = Index::open(&idx).unwrap();
        let r = import(&vault, &index, &source, |_, _| {}).unwrap();

        // a.jpg and a-copy.jpg are the same file: one is imported, one is a duplicate.
        assert_eq!((r.imported, r.duplicates, r.videos, r.other), (3, 1, 1, 1), "{r:?}");
        assert!(r.failed.is_empty());
        // Earliest capture date in the batch (b.jpg, 18 Oct) names the folder.
        let folder = vault.join("2026/2026-10-18 Press night");
        assert_eq!(r.folder.as_deref(), Some("2026/2026-10-18 Press night"));
        for name in ["b.jpg", "roll/c.jpg"] {
            let copy = folder.join(name);
            assert_eq!(fs::read(&copy).unwrap(), fs::read(source.join(name)).unwrap());
            let sc = sidecar::read(&copy).unwrap().unwrap();
            assert_eq!(sc.hash, hash_file(&copy).unwrap());
            assert_eq!(sc.original_filename, Path::new(name).file_name().unwrap().to_str().unwrap());
            assert!(index.thumb_path(&sc.hash).exists());
        }
        assert!(!folder.join("clip.mov").exists());
        assert!(!folder.join("notes.txt").exists());
        // Source untouched.
        assert!(source.join("a.jpg").exists() && source.join("clip.mov").exists());

        let assets = index.list().unwrap();
        assert_eq!(assets.len(), 3);
        let b = assets.iter().find(|a| a.original_filename == "b.jpg").unwrap();
        assert_eq!(b.camera.as_deref(), Some("Canon EOS R6"));
        assert_eq!(b.lens.as_deref(), Some("RF35mm F1.8"));
        assert_eq!(b.captured_at.as_deref(), Some("2026-10-18T09:00:00"));
        assert_eq!((b.width, b.height), (Some(48), Some(64)));

        // Importing the same folder again brings nothing in and makes no new folder.
        let again = import(&vault, &index, &source, |_, _| {}).unwrap();
        assert_eq!((again.imported, again.duplicates, again.folder), (0, 4, None));
        assert!(!vault.join("2026/2026-10-18 Press night 2").exists());
    }

    #[test]
    fn refuses_folders_inside_the_vault() {
        let (_tmp, vault, _source, idx) = setup();
        let index = Index::open(&idx).unwrap();
        assert!(import(&vault, &index, &vault, |_, _| {}).is_err());
        assert!(import(&vault, &index, &vault.join(".fixer"), |_, _| {}).is_err());
    }

    #[test]
    fn rebuild_from_vault_alone() {
        let (_tmp, vault, source, idx) = setup();
        let index = Index::open(&idx).unwrap();
        import(&vault, &index, &source, |_, _| {}).unwrap();
        let before = index.list().unwrap();
        // Favourite one photo the way the app does: sidecar first, then index.
        let fav = before.iter().find(|a| a.original_filename == "b.jpg").unwrap();
        let photo = vault.join(&fav.path);
        let mut sc = sidecar::read(&photo).unwrap().unwrap();
        sc.favorite = true;
        sidecar::write(&photo, &sc).unwrap();
        drop(index);

        // Lose the whole index folder, database and thumbnails included.
        fs::remove_dir_all(&idx).unwrap();
        let mut index = Index::open(&idx).unwrap();
        assert_eq!(index.rebuild(&vault).unwrap(), 3);

        let after = index.list().unwrap();
        let key = |a: &crate::index::Asset| {
            (
                a.path.clone(),
                a.original_filename.clone(),
                a.favorite,
                a.captured_at.clone(),
                a.camera.clone(),
                a.thumb.is_some(),
            )
        };
        let mut b: Vec<_> = before.iter().map(key).collect();
        let mut a: Vec<_> = after.iter().map(key).collect();
        b.sort();
        a.sort();
        // Same rows, except the favourite made after the first listing now shows.
        for row in b.iter_mut().filter(|r| r.1 == "b.jpg") {
            row.2 = true;
        }
        assert_eq!(a, b);
        // Rebuild writes nothing into the vault: only photos, sidecars and .fixer/.
        for f in vault::walk(&vault).unwrap() {
            let n = f.to_string_lossy();
            assert!(n.ends_with(".jpg") || n.ends_with(".jpg.xmp"), "{n}");
        }
    }

    #[test]
    fn labyrinth_deliveries_become_rolls() {
        let tmp = tempfile::tempdir().unwrap();
        let vault = tmp.path().join("Vault");
        crate::vault::create(&vault).unwrap();
        let index = Index::open(&tmp.path().join("index")).unwrap();
        let lab = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/labyrinth");

        let r = import(&vault, &index, &lab, |_, _| {}).unwrap();
        assert_eq!((r.imported, r.rolls), (3, 2), "{r:?}");
        assert!(r.failed.is_empty(), "{r:?}");

        let mut rolls: Vec<_> = roll::load_all(&vault).unwrap().into_values().collect();
        rolls.sort_by(|a, b| a.name.cmp(&b.name));
        let got: Vec<_> =
            rolls.iter().map(|r| (r.name.as_str(), r.scanned.as_str(), r.format.as_str())).collect();
        // Scan dates come from Info_HD.txt, not the scans' EXIF (2026-12-02).
        assert_eq!(
            got,
            [("Test_010126-35 #1", "2026-01-01", "35mm"), ("Test_020126-35", "2026-01-02", "35mm")]
        );
        assert!(rolls[0].lab_info.starts_with("Info_HD.txt\n[CDINFO]"));

        let mut frames: Vec<_> = index.list().unwrap().into_iter().map(|a| (a.path, a.frame_no)).collect();
        frames.sort();
        let frames: Vec<_> = frames.into_iter().map(|(_, n)| n).collect();
        assert_eq!(frames, [Some(1), Some(2), Some(1)]);
    }

    #[test]
    fn lab_folders_become_rolls_and_survive_a_rebuild() {
        let tmp = tempfile::tempdir().unwrap();
        let vault = tmp.path().join("Vault");
        crate::vault::create(&vault).unwrap();
        let idx = tmp.path().join("index");
        let index = Index::open(&idx).unwrap();
        let lab = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/lab");

        let r = import(&vault, &index, &lab, |_, _| {}).unwrap();
        assert_eq!((r.imported, r.other, r.rolls), (3, 0, 1), "{r:?}");
        assert!(r.failed.is_empty(), "{r:?}");

        let rolls = roll::load_all(&vault).unwrap();
        let mut roll = rolls.values().next().unwrap().clone();
        assert_eq!(roll.name, "00022673");
        assert_eq!(roll.folder, format!("{}/00022673", r.folder.unwrap()));
        assert_eq!(roll.scanned, "2026-12-02");
        assert!(roll.stock.is_empty(), "a new roll is a draft");

        let assets = index.list().unwrap();
        let frames: Vec<_> = assets.iter().map(|a| (a.frame_no, a.date_source.as_str())).collect();
        // The scans' EXIF dates are scan dates, so the shot date is unknown until the roll says.
        assert_eq!(frames, [(Some(1), "unknown"), (Some(2), "unknown"), (Some(3), "unknown")]);
        assert!(assets.iter().all(|a| a.roll_id.as_deref() == Some(roll.id.as_str())));

        // Fill the roll in and override one frame, the way the app does: files first.
        roll.stock = "Kodak Portra 400".into();
        roll.shot_from = "2026-08".into();
        roll::save(&vault, &roll).unwrap();
        let two = vault.join(&assets[1].path);
        let mut sc = sidecar::read(&two).unwrap().unwrap();
        sc.shot_date = "2026-08-14".into();
        sidecar::write(&two, &sc).unwrap();
        drop(index);

        fs::remove_dir_all(&idx).unwrap();
        let mut index = Index::open(&idx).unwrap();
        assert!(index.stale);
        assert_eq!(index.rebuild(&vault).unwrap(), 3);
        let got: Vec<_> = index
            .list()
            .unwrap()
            .into_iter()
            .map(|a| (a.frame_no, a.shot_date, a.date_source, a.set_shot_date))
            .collect();
        let d = |s: &str| Some(s.to_string());
        assert_eq!(
            got,
            [
                (Some(1), d("2026-08"), "roll".into(), None),
                (Some(3), d("2026-08"), "roll".into(), None),
                (Some(2), d("2026-08-14"), "frame".into(), d("2026-08-14")),
            ]
        );
    }

    #[test]
    fn any_folder_can_be_marked_as_a_roll() {
        let (_tmp, vault, source, idx) = setup();
        let index = Index::open(&idx).unwrap();
        let r = import(&vault, &index, &source, |_, _| {}).unwrap();
        assert_eq!(r.rolls, 0, "Press night is not a lab folder");
        let folder = r.folder.unwrap();

        let roll = roll::make(&vault, &index, &folder, "Press night", String::new()).unwrap();
        // a-copy.jpg (a.jpg's twin, imported first) and b.jpg don't carry the roll's name, so they're numbered in name order.
        let mut frames: Vec<_> = index
            .list()
            .unwrap()
            .into_iter()
            .filter(|a| a.roll_id.as_deref() == Some(roll.id.as_str()))
            .map(|a| (a.original_filename, a.frame_no))
            .collect();
        frames.sort();
        assert_eq!(frames, [("a-copy.jpg".into(), Some(1)), ("b.jpg".into(), Some(2))]);
        // Only photos directly in the folder; and a folder can't be made a roll twice.
        assert!(roll::make(&vault, &index, &folder, "again", String::new()).is_err());
    }
}
