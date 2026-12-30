//! Syncing the sources set to do it by themselves: when one is connected, and when
//! something in it changes. A linked one also has its originals looked at when it's connected.

use crate::commands::library::emit_progress;
use crate::error::Result;
use crate::library::{ImportOptions, ImportReport, Library, SETTLES_IN, SyncReport};
use crate::state::AppState;
use crate::vault::source::Source;
use crate::watch::Watcher;
use notify_debouncer_mini::notify::RecursiveMode;
use notify_debouncer_mini::{DebounceEventResult, new_debouncer};
use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::sync::{Arc, Mutex, PoisonError, Weak};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, Runtime};

/// How often to see which sources are connected.
const LOOK: Duration = Duration::from_secs(5);

/// How long to wait after a sync fails, doubling each time up to an hour.
const RETRY: Duration = Duration::from_secs(60);

#[derive(Serialize, Clone)]
struct Failed {
    name: String,
    error: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Synced {
    source_id: String,
    name: String,
    report: ImportReport,
}

/// A connected source, and when something in it last changed. `None` once that's synced.
struct Watched {
    source: Source,
    changed: Arc<Mutex<Option<Instant>>>,
    /// How many syncs in a row have failed.
    failures: u32,
    /// `None` when its disk can't be watched: it then syncs when connected and when asked.
    _watcher: Option<Watcher>,
}

impl Watched {
    fn new(source: Source) -> Watched {
        let changed = Arc::new(Mutex::new(Some(Instant::now())));
        let watcher = watch(&source, changed.clone())
            .inspect_err(|e| eprintln!("can't watch {}: {e}", source.path.display()))
            .ok();
        Watched { source, changed, failures: 0, _watcher: watcher }
    }

    /// Whether it has changed and then been left alone for a while.
    fn take_due(&self) -> bool {
        let mut changed = self.changed.lock().unwrap_or_else(PoisonError::into_inner);
        changed.take_if(|at| at.elapsed() >= SETTLES_IN).is_some()
    }
}

fn watch(source: &Source, changed: Arc<Mutex<Option<Instant>>>) -> Result<Watcher> {
    let mark = move |_: DebounceEventResult| set_changed(&changed, Instant::now());
    let mut watcher = new_debouncer(Duration::from_secs(1), mark).map_err(std::io::Error::other)?;
    watcher.watcher().watch(&source.path, RecursiveMode::Recursive).map_err(std::io::Error::other)?;
    Ok(watcher)
}

fn set_changed(changed: &Mutex<Option<Instant>>, at: Instant) {
    *changed.lock().unwrap_or_else(PoisonError::into_inner) = Some(at);
}

/// Look after `library`'s sources until it's closed.
pub fn start<R: Runtime>(app: AppHandle<R>, library: Weak<Library>) {
    std::thread::spawn(move || {
        let mut connected = None;
        let mut watched = HashMap::<String, Watched>::new();
        loop {
            {
                let Some(library) = library.upgrade() else { return };
                if let Err(e) = look(&app, &library, &mut connected, &mut watched) {
                    eprintln!("looking for sources: {e}");
                }
            }
            std::thread::sleep(LOOK);
        }
    });
}

fn look<R: Runtime>(
    app: &AppHandle<R>,
    library: &Library,
    connected: &mut Option<HashSet<String>>,
    watched: &mut HashMap<String, Watched>,
) -> Result<()> {
    let sources = library.sources()?.into_iter().filter(|state| state.connected).map(|state| state.source);
    let sources: HashMap<String, Source> = sources.map(|source| (source.id.clone(), source)).collect();
    let now: HashSet<String> = sources.keys().cloned().collect();
    let before = connected.replace(now.clone());
    if before.as_ref().is_some_and(|before| *before != now) {
        app.emit("sources-changed", ())?;
    }
    let mut changed = 0;
    for source in sources.values().filter(|source| source.linked) {
        if before.as_ref().is_none_or(|before| !before.contains(&source.id)) {
            changed += library.check_originals(source)?;
        }
    }
    if changed > 0 {
        app.emit("library-changed", SyncReport { changed, merged: 0 })?;
    }
    watched.retain(|id, watched| sources.get(id) == Some(&watched.source));
    for (id, source) in sources {
        if source.automatic && !watched.contains_key(&id) {
            watched.insert(id, Watched::new(source));
        }
    }
    // Only the vault that's open is synced and reported on, though a sync already running
    // when another is opened finishes.
    let is_open = || {
        let open = app.state::<AppState>().library();
        open.is_ok_and(|open| open.vault().id == library.vault().id)
    };
    for watched in watched.values_mut() {
        if !is_open() {
            break;
        }
        if !watched.take_due() {
            continue;
        }
        let Source { id, name, path, linked, .. } = &watched.source;
        let options = ImportOptions { settled_only: true, ..Default::default() };
        let progress = emit_progress(app.clone(), "source-progress");
        // Clears what the last one left, since finding the photos comes first.
        progress(0, 0);
        library.set_syncing(Some(id));
        let started = app.emit("sources-changed", ());
        let synced = library.sync_source(id, options, progress);
        library.set_syncing(None);
        started.and_then(|()| app.emit("sources-changed", ()))?;
        match synced {
            Ok(report) => {
                watched.failures = 0;
                // One the person stopped waits for the next change, unless it was another
                // import they stopped while this waited its turn.
                if report.never_began || (report.unsettled > 0 && !report.stopped) {
                    set_changed(&watched.changed, Instant::now());
                }
                if report.did_something() && is_open() {
                    let synced = Synced { source_id: id.clone(), name: name.clone(), report };
                    app.emit("source-synced", synced)?;
                } else if *linked && is_open() {
                    // Files may have been moved, edited or removed.
                    app.emit("library-changed", SyncReport::default())?;
                }
            }
            Err(e) => {
                eprintln!("syncing {}: {e}", path.display());
                set_changed(&watched.changed, Instant::now() + retry_after(watched.failures));
                // One that was unplugged syncs when it's back.
                if watched.failures == 0 && path.is_dir() && is_open() {
                    app.emit("source-sync-failed", Failed { name: name.clone(), error: e.to_string() })?;
                }
                watched.failures += 1;
            }
        }
    }
    Ok(())
}

fn retry_after(failures: u32) -> Duration {
    RETRY * 2u32.pow(failures.min(6)).min(60)
}
