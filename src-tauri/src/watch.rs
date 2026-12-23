//! Keeping the open library in step with its vault while Fixer runs. FSEvents says when
//! something in the vault changed; a sync then works out what.

use crate::error::Result;
use crate::library::{Library, SyncReport};
use crate::vault::FIXER_DIR;
use notify_debouncer_mini::notify::{RecommendedWatcher, RecursiveMode};
use notify_debouncer_mini::{DebounceEventResult, DebouncedEventBatch, Debouncer, new_debouncer};
use serde::Serialize;
use std::path::{Component, Path};
use std::sync::{Arc, Weak};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Runtime};

pub type Watcher = Debouncer<RecommendedWatcher>;

/// FSEvents doesn't see what other machines change on a network volume, so those vaults
/// are also synced this often.
const POLL: Duration = Duration::from_secs(30);

#[derive(Serialize, Clone)]
struct Progress {
    done: usize,
    total: usize,
}

/// Watch `library`'s vault until the watcher is dropped. Without one (a disk FSEvents
/// can't watch) the vault is still synced when it opens and from the menu.
pub fn start<R: Runtime>(app: &AppHandle<R>, library: &Arc<Library>) -> Option<Watcher> {
    let vault = library.vault().path.clone();
    if is_network(&vault) {
        poll(app.clone(), Arc::downgrade(library));
    }
    let (app, library) = (app.clone(), Arc::downgrade(library));
    let fixer = vault.join(FIXER_DIR);
    let mut watcher = new_debouncer(Duration::from_secs(1), move |batch: DebounceEventResult| {
        let events = match batch {
            Ok(DebouncedEventBatch::Events(events)) => Some(events),
            Ok(_) => None,
            Err(e) => return eprintln!("watching the vault: {e}"),
        };
        let Some(library) = library.upgrade() else { return };
        // Before the sync, which reads the rolls and collections this may change.
        let settled = settle(&library, events.iter().flatten().map(|e| e.path.as_path()));
        let records = events.as_ref().is_none_or(|events| events.iter().any(|e| is_record(&fixer, &e.path)));
        if settled == Settled::default()
            && !records
            && events.is_some_and(|events| library.in_step(events.iter().map(|e| e.path.as_path())))
        {
            return;
        }
        if let Err(e) = sync_after(&app, &library, records, settled) {
            eprintln!("syncing the vault: {e}");
        }
    })
    .inspect_err(|e| eprintln!("can't watch the vault: {e}"))
    .ok()?;
    watcher
        .watcher()
        .watch(&vault, RecursiveMode::Recursive)
        .inspect_err(|e| eprintln!("can't watch the vault: {e}"))
        .ok()?;
    Some(watcher)
}

/// Sync every `POLL` until the library is closed.
/// Roll and collection files changed elsewhere only reload the page when a photo
/// changed too; compare `.fixer/` stamps here if that's missed.
fn poll<R: Runtime>(app: AppHandle<R>, library: Weak<Library>) {
    std::thread::spawn(move || {
        loop {
            std::thread::sleep(POLL);
            let Some(library) = library.upgrade() else { return };
            if let Err(e) = sync(&app, &library, false) {
                eprintln!("syncing the vault: {e}");
            }
        }
    });
}

/// Sync, then tell the page if anything it shows changed. `records`: rolls, collections or
/// kit may have changed, which the page reloads.
pub fn sync<R: Runtime>(app: &AppHandle<R>, library: &Library, records: bool) -> Result<SyncReport> {
    sync_after(app, library, records, Settled::default())
}

fn sync_after<R: Runtime>(
    app: &AppHandle<R>,
    library: &Library,
    records: bool,
    settled: Settled,
) -> Result<SyncReport> {
    let mut report = library
        .sync(|done, total| {
            // Progress is only for show; a missed update changes nothing.
            let _ = app.emit("sync-progress", Progress { done, total });
        })
        // Some photos may have been read, and the page is waiting to hear the sync is over.
        .inspect_err(|_| drop(app.emit("library-changed", SyncReport::default())))?;
    report.changed += settled.records;
    report.merged += settled.photos;
    if records || report.changed > 0 || report.merged > 0 {
        app.emit("library-changed", &report)?;
    }
    Ok(report)
}

/// Files brought up to date with versions iCloud Drive kept.
#[derive(Default, PartialEq)]
struct Settled {
    photos: usize,
    records: usize,
}

fn settle<'a>(library: &Library, files: impl Iterator<Item = &'a Path>) -> Settled {
    let mut settled = Settled::default();
    for file in files {
        match library.settle_versions(file) {
            Ok(true) if file.extension().is_some_and(|ext| ext == "xmp") => settled.photos += 1,
            Ok(true) => settled.records += 1,
            Ok(false) => {}
            // Its versions stay unresolved, so the next check tries again.
            Err(e) => eprintln!("{}: {e}", file.display()),
        }
    }
    settled
}

/// Settle versions that arrived while Fixer was closed. In the background, because asking
/// about every file in a large vault takes seconds.
pub fn settle_all<R: Runtime>(app: AppHandle<R>, library: Weak<Library>) {
    std::thread::spawn(move || {
        let files = library.upgrade().map(|library| library.versioned_files());
        let files = match files {
            Some(Ok(files)) => files,
            Some(Err(e)) => return eprintln!("looking for conflicts: {e}"),
            None => return,
        };
        let mut settled = Settled::default();
        for file in &files {
            // The vault may be closed partway through.
            let Some(library) = library.upgrade() else { return };
            let one = settle(&library, std::iter::once(file.as_path()));
            settled.photos += one.photos;
            settled.records += one.records;
        }
        let Some(library) = library.upgrade() else { return };
        if settled != Settled::default()
            && let Err(e) = sync_after(&app, &library, settled.records > 0, settled)
        {
            eprintln!("syncing the vault: {e}");
        }
    });
}

/// A file in `.fixer/` other than a set-aside conflict copy.
fn is_record(fixer: &Path, path: &Path) -> bool {
    path.strip_prefix(fixer)
        .is_ok_and(|rest| rest.components().next() != Some(Component::Normal("conflicts".as_ref())))
}

#[cfg(target_os = "macos")]
fn is_network(path: &Path) -> bool {
    use std::os::unix::ffi::OsStrExt;
    let Ok(path) = std::ffi::CString::new(path.as_os_str().as_bytes()) else { return false };
    // SAFETY: `path` is NUL-terminated and `stats` is a plain struct statfs fills in.
    let mut stats: libc::statfs = unsafe { std::mem::zeroed() };
    let found = unsafe { libc::statfs(path.as_ptr(), &mut stats) } == 0;
    found && stats.f_flags & libc::MNT_LOCAL as u32 == 0
}

#[cfg(not(target_os = "macos"))]
fn is_network(_path: &Path) -> bool {
    false
}

#[cfg(test)]
mod tests {
    use crate::library::Library;
    use crate::library::test_support::{copy_fixture, new_library};
    use std::fs;
    use std::sync::mpsc;
    use tauri::Listener;
    use tauri::test::mock_app;

    #[test]
    fn a_sync_that_fails_still_says_it_is_over() {
        let (tmp, mac_a) = new_library();
        mac_a.import(&copy_fixture("scans", &tmp.path().join("scans")), |_, _| {}).unwrap();
        let mac_b = Library::open(mac_a.vault().clone(), &tmp.path().join("index-b")).unwrap();
        let photo = mac_a.vault().path.join(&mac_a.assets().unwrap()[0].path);
        let sidecar = crate::vault::sidecar::path_for(&photo);
        fs::copy(&sidecar, photo.with_file_name("conflict 2.jpg.xmp")).unwrap();
        fs::write(mac_a.vault().path.join(".fixer/conflicts"), "in the way of the folder").unwrap();

        let app = mock_app();
        let (tx, rx) = mpsc::channel();
        app.listen_any("library-changed", move |_| tx.send(()).unwrap());
        assert!(super::sync(app.handle(), &mac_b, false).is_err());
        assert!(rx.try_recv().is_ok());
    }

    #[test]
    fn a_local_disk_is_not_a_network_volume() {
        assert!(!super::is_network(tempfile::tempdir().unwrap().path()));
    }
}
