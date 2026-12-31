//! Copying linked photos into the vault, in place of their links. The reverse of `replace`.

use super::Library;
use super::import::{Folders, ImportReport, NewPhoto, copy_verified};
use crate::dates;
use crate::error::{Error, Result};
use crate::vault::history::{self, Import};
use crate::vault::linked::{self, Original};
use crate::vault::sidecar::{self, Sidecar};
use crate::vault::source::{self, Source};
use crate::vault::{relative_path, versions};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashSet};
use std::ffi::CString;
use std::fs;
use std::os::unix::ffi::OsStrExt;
use std::path::{Path, PathBuf};

/// Which linked photos. Ones the vault has already, and ones in Recently Deleted, are passed over.
#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub enum LinkedPhotos {
    Photos(Vec<i64>),
    /// Every photo a source links.
    Source(String),
}

/// What copying them would take.
#[derive(Serialize, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Links {
    /// How many could be copied now, the online-only ones among them.
    pub count: usize,
    pub size: u64,
    pub online_only: usize,
    pub download_size: u64,
    /// Their originals are missing or not connected.
    pub unavailable: usize,
    /// Bytes free on the vault's disk.
    pub free: u64,
}

#[derive(Serialize, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct CopyReport {
    pub copied: usize,
    /// Still linked, because their originals are missing or not connected.
    pub unavailable: usize,
    /// `<file>: <reason>` for each photo that couldn't be copied.
    pub failed: Vec<String>,
    pub stopped: bool,
}

struct Link {
    /// In the vault.
    photo: PathBuf,
    /// In the source's folder.
    path: PathBuf,
    file: PathBuf,
}

/// Copies going into the vault from one source.
struct Copying {
    folders: Folders,
    record: PathBuf,
    /// Notes which of the vault's folders are the source's, as an import does.
    import: Import<ImportReport>,
}

impl Library {
    pub fn links(&self, which: &LinkedPhotos) -> Result<Links> {
        let mut links = Links { free: free_space(&self.vault.path)?, ..Default::default() };
        for link in self.links_of(which)?.into_values().flatten() {
            let size = fs::metadata(&link.file).map_or(0, |meta| meta.len());
            match Original::of(&link.file) {
                Original::Missing => {
                    links.unavailable += 1;
                    continue;
                }
                Original::OnlineOnly => {
                    links.online_only += 1;
                    links.download_size += size;
                }
                Original::Here => {}
            }
            links.count += 1;
            links.size += size;
        }
        Ok(links)
    }

    /// Copy photos into the vault from the folders they're linked from, downloading any that are
    /// online only. They keep their ids and everything in their sidecars.
    pub fn copy_links(&self, which: &LinkedPhotos, progress: impl Fn(usize, usize)) -> Result<CopyReport> {
        let stopping = self.locks.stop_import.requested();
        let _busy = self.lock();
        let mut links = self.links_of(which)?;
        let mut report = CopyReport::default();
        for links in links.values_mut() {
            let before = links.len();
            links.retain(|link| Original::of(&link.file) != Original::Missing);
            report.unavailable += before - links.len();
        }
        links.retain(|_, links| !links.is_empty());
        let total = links.values().map(Vec::len).sum();
        let mut done = 0;
        for (id, links) in links {
            let source = self.connected_source(&id)?;
            let mut copying = self.start_copying(&source)?;
            for link in links {
                if stopping() {
                    report.stopped = true;
                    return Ok(report);
                }
                progress(done, total);
                done += 1;
                match self.copy_link(&link, &source, &mut copying) {
                    Ok(true) => report.copied += 1,
                    Ok(false) => {}
                    Err(e) => {
                        self.connected_source(&id)?;
                        report.failed.push(format!("{}: {e}", link.file.display()));
                    }
                }
            }
        }
        Ok(report)
    }

    /// By source.
    fn links_of(&self, which: &LinkedPhotos) -> Result<BTreeMap<String, Vec<Link>>> {
        let rows = match which {
            LinkedPhotos::Source(id) => self.index.linked(id)?,
            LinkedPhotos::Photos(ids) => {
                let mut rows = self.index.linked("")?;
                let chosen = ids.iter().filter_map(|id| self.index.path_of(*id).ok()).collect::<HashSet<_>>();
                rows.retain(|row| chosen.contains(&row.path));
                rows
            }
        };
        let mut links = BTreeMap::<String, Vec<Link>>::new();
        for row in rows.into_iter().filter(|row| !row.deleted) {
            let photo = self.vault.path.join(row.path);
            let Some((id, path)) = self.link(&photo) else { continue };
            let file = source::load(&self.vault.path, &id)?.path.join(&path);
            links.entry(id).or_default().push(Link { photo, path, file });
        }
        Ok(links)
    }

    fn start_copying(&self, source: &Source) -> Result<Copying> {
        Ok(Copying {
            folders: Folders::for_source(self, &self.vault.path, source)?,
            record: history::new_import(&self.vault.path),
            import: Import {
                imported_at: dates::timestamp(),
                source: source.path.clone(),
                source_id: Some(source.id.clone()),
                folders: Vec::new(),
                latest: None,
                replaced_links: true,
                report: ImportReport::default(),
            },
        })
    }

    /// Returns false if the photo is no longer one to copy.
    fn copy_link(&self, link: &Link, source: &Source, copying: &mut Copying) -> Result<bool> {
        let Link { photo, path, file } = link;
        let Some(mut sidecar) = sidecar::read(photo)? else { return Ok(false) };
        let last_read = sidecar.linked_file.as_ref().map(|file| file.stamp.clone());
        if linked::is_unread(&sidecar.hash) || last_read != Some(linked::file_stamp(file)) {
            self.read_linked(file, photo)?;
            sidecar = sidecar::read_or_new(photo)?;
        }
        let taken = sidecar.linked_file.and_then(|file| file.info.captured_at);
        let new = NewPhoto { path: file.clone(), hash: sidecar.hash, captured_at: taken };
        let dir = copying.folders.pick(&source.path, &new);
        let into = relative_path(&self.vault.path, &dir);
        if !copying.import.folders.contains(&into) {
            copying.import.folders.push(into);
            history::save_import(&copying.record, &copying.import)?;
        }
        let copy = dir.join(path);
        copy_verified(file, &copy, &new.hash)?;
        let moved = self.move_into_vault(photo, &copy, &new.hash);
        if !matches!(moved, Ok(true)) && !sidecar::path_for(&copy).exists() {
            // Just made here, and the original is still in its folder.
            fs::remove_file(&copy)?;
        }
        moved
    }

    /// Give a linked photo the copy just made of it.
    fn move_into_vault(&self, photo: &Path, copy: &Path, hash: &str) -> Result<bool> {
        let _editing = self.lock_edits();
        let before = sidecar::read(photo)?;
        let Some(before) = before.filter(|sidecar| sidecar.deleted_at.is_empty() && sidecar.hash == hash)
        else {
            return Ok(false);
        };
        if !versions::unresolved(&sidecar::path_for(photo)).is_empty() {
            return Err(Error::invalid("Another Mac changed this photo. Try again once iCloud has synced."));
        }
        let copied = sidecar::write(photo, &Sidecar { linked_file: None, ..before.clone() })
            .and_then(|()| self.move_photo(photo, copy, Original::Here, None));
        if let Err(e) = copied {
            self.put_back(photo, copy, &before)?;
            return Err(e);
        }
        Ok(true)
    }
}

/// Bytes an app can use on the disk `path` is on.
fn free_space(path: &Path) -> Result<u64> {
    let path = CString::new(path.as_os_str().as_bytes()).map_err(|_| Error::invalid("Not a file path."))?;
    let mut stats: libc::statvfs = unsafe { std::mem::zeroed() };
    if unsafe { libc::statvfs(path.as_ptr(), &mut stats) } != 0 {
        return Err(std::io::Error::last_os_error().into());
    }
    // The fields are narrower on macOS than elsewhere.
    #[allow(clippy::unnecessary_cast)]
    Ok(stats.f_bavail as u64 * stats.f_frsize as u64)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::test_support::*;
    use crate::library::{CopiedFrom, NewReview};
    use crate::vault::edit::Edit;

    fn whole(drive: &Drive) -> LinkedPhotos {
        LinkedPhotos::Source(drive.id.clone())
    }

    fn copy(drive: &Drive, which: LinkedPhotos) -> CopyReport {
        let report = drive.library.copy_links(&which, |_, _| {}).unwrap();
        assert_eq!(report.failed, Vec::<String>::new());
        report
    }

    #[test]
    fn a_copied_link_is_the_same_photo_in_the_vault() {
        let drive = Drive::new();
        let library = &drive.library;
        drive.edit("01.jpg", Edit::Rating(4));
        let before = drive.photo("01.jpg");
        library.start_review(NewReview { ids: vec![before.id], ..Default::default() }).unwrap();

        assert_eq!(copy(&drive, LinkedPhotos::Photos(vec![before.id])).copied, 1);
        let after = drive.photo("01.jpg");
        assert_eq!((after.id, after.rating, after.link.is_none()), (before.id, 4, true));
        assert_eq!(after.imported_at, before.imported_at);
        let file = library.vault.path.join(&after.path);
        assert_eq!(fs::read(&file).unwrap(), fs::read(drive.path.join("01.jpg")).unwrap());
        assert!(sidecar::read(&file).unwrap().unwrap().linked_file.is_none());
        assert_eq!(linked::sidecars(&library.vault.path, &drive.id).unwrap().len(), 2);
        assert_eq!(
            library.copied_from(after.id).unwrap(),
            Some(CopiedFrom {
                path: drive.path.join("01.jpg"),
                is_file: true,
                source_id: Some(drive.id.clone())
            })
        );
        let syncs = library.syncs(&drive.id).unwrap();
        let replaced = syncs.iter().filter(|sync| sync.replaced_links).flat_map(|sync| &sync.folders);
        assert!(replaced.eq([&relative_path(&library.vault.path, file.parent().unwrap())]));
        assert_eq!(syncs.len(), 2);
        assert_eq!((drive.sync().imported, library.assets().unwrap().len()), (0, 3));
    }

    #[test]
    fn copying_leaves_out_what_is_missing_or_deleted() {
        let drive = Drive::new();
        drive.edit("02.jpg", Edit::Deleted(true));
        fs::rename(drive.path.join("03.jpg"), drive.tmp.path().join("03.jpg")).unwrap();
        let links = drive.library.links(&whole(&drive)).unwrap();
        assert_eq!((links.count, links.unavailable, links.online_only), (1, 1, 0));
        assert!(links.size > 0 && links.free > 0);
        let report = copy(&drive, whole(&drive));
        assert_eq!((report.copied, report.unavailable), (1, 1));
        assert!(drive.photo("01.jpg").link.is_none());
        assert!(drive.photo("02.jpg").link.is_some() && drive.photo("03.jpg").link.is_some());
    }

    #[test]
    fn a_folder_that_is_unplugged_copies_nothing() {
        let drive = Drive::new();
        drive.unplug();
        let report = copy(&drive, whole(&drive));
        assert_eq!((report.copied, report.unavailable), (0, 3));
        assert!(drive.photo("01.jpg").link.is_some());
    }

    #[test]
    fn a_source_switched_to_copying_keeps_track_of_its_links() {
        let drive = Drive::new();
        let library = &drive.library;
        library.set_linked(&drive.id, false).unwrap();
        fs::write(
            drive.path.join("new.jpg"),
            [fs::read(drive.path.join("01.jpg")).unwrap(), vec![1]].concat(),
        )
        .unwrap();
        fs::rename(drive.path.join("02.jpg"), drive.path.join("renamed.jpg")).unwrap();
        assert_eq!(drive.sync().imported, 1);
        assert!(drive.photo("new.jpg").link.is_none());
        assert!(drive.photo("renamed.jpg").link.is_some());
        assert_eq!(library.assets().unwrap().len(), 4);

        assert_eq!(copy(&drive, whole(&drive)).copied, 3);
        assert!(linked::sidecars(&library.vault.path, &drive.id).unwrap().is_empty());
        library.remove_source(&drive.id, false).unwrap();
        assert_eq!(library.assets().unwrap().len(), 4);
        assert!(library.storage().unwrap().disconnected.is_empty());
    }

    #[test]
    fn a_source_with_links_left_keeps_them_when_it_is_disconnected() {
        let drive = Drive::new();
        drive.library.set_linked(&drive.id, false).unwrap();
        drive.edit("01.jpg", Edit::Rating(5));
        drive.library.remove_source(&drive.id, false).unwrap();
        assert!(drive.library.assets().unwrap().is_empty());
        assert_eq!(link(&drive.library, &drive.path), drive.id);
        drive.sync();
        assert_eq!(drive.photo("01.jpg").rating, 5);
    }

    #[test]
    fn undoing_a_disconnect_brings_back_the_links_of_a_source_that_copies() {
        let drive = Drive::new();
        let library = &drive.library;
        library.set_linked(&drive.id, false).unwrap();
        drive.edit("01.jpg", Edit::Rating(5));
        let source = drive.source();
        library.remove_source(&drive.id, false).unwrap();
        library.save_source(source).unwrap();
        assert_eq!((library.assets().unwrap().len(), drive.photo("01.jpg").rating), (3, 5));
        assert_eq!((drive.sync().imported, library.assets().unwrap().len()), (0, 3));
    }

    #[test]
    fn links_that_are_not_indexed_are_kept_when_a_source_is_removed() {
        let drive = Drive::new();
        let library = &drive.library;
        library.set_linked(&drive.id, false).unwrap();
        let photos: Vec<_> = library.assets().unwrap().into_iter().map(|photo| photo.path).collect();
        library.index.remove(&photos).unwrap();
        library.remove_source(&drive.id, false).unwrap();
        assert_eq!(linked::sidecars(&library.vault.path, &drive.id).unwrap().len(), 3);
        assert_eq!(library.storage().unwrap().disconnected.len(), 1);
    }

    #[test]
    fn a_failed_copy_leaves_the_link_and_no_copy() {
        let drive = Drive::new();
        let library = &drive.library;
        let photo = library.vault.path.join(drive.photo("01.jpg").path);
        let hash = sidecar::read(&photo).unwrap().unwrap().hash;
        let copy = library.vault.path.join("2023/Drive/01.jpg");
        copy_verified(&drive.path.join("01.jpg"), &copy, &hash).unwrap();
        fs::write(sidecar::path_for(&copy), "in the way").unwrap();
        library.move_into_vault(&photo, &copy, &hash).unwrap_err();
        assert!(sidecar::read(&photo).unwrap().unwrap().linked_file.is_some());
        assert!(drive.photo("01.jpg").link.is_some());
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn an_online_only_photo_is_read_before_it_is_copied() {
        let drive = Drive::unsynced();
        let file = drive.path.join("01.jpg");
        set_online_only(&file, true);
        drive.sync();
        let links = drive.library.links(&whole(&drive)).unwrap();
        assert_eq!((links.count, links.online_only), (3, 1));
        assert_eq!(copy(&drive, whole(&drive)).copied, 3);
        let after = drive.photo("01.jpg");
        assert!(after.link.is_none() && !after.path.is_empty());
        let copy = drive.library.vault.path.join(after.path);
        assert_eq!(sidecar::read(&copy).unwrap().unwrap().hash, crate::content_hash::of_file(&copy).unwrap());
        assert!(after.captured_at.is_some());
    }
}
