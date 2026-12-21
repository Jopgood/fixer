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
        let records = events.as_ref().is_none_or(|events| events.iter().any(|e| is_record(&fixer, &e.path)));
        if !records && events.is_some_and(|events| library.in_step(events.iter().map(|e| e.path.as_path()))) {
            return;
        }
        if let Err(e) = sync(&app, &library, records) {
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
/// ponytail: roll and collection files changed elsewhere only reload the page when a photo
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
    let report = library.sync(|done, total| {
        // Progress is only for show; a missed update changes nothing.
        let _ = app.emit("sync-progress", Progress { done, total });
    })?;
    if records || report.changed > 0 || report.merged > 0 {
        app.emit("library-changed", &report)?;
    }
    Ok(report)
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
    #[test]
    fn a_local_disk_is_not_a_network_volume() {
        assert!(!super::is_network(tempfile::tempdir().unwrap().path()));
    }
}
