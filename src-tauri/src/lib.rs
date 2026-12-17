mod ai;
mod collection;
mod import;
mod index;
mod kit;
mod media;
mod roll;
mod sidecar;
mod vault;

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Emitter, Manager, State};

pub type Res<T> = Result<T, String>;

pub fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

/// `~/Library/Application Support/Fixer`: app settings, plus one index folder per vault.
fn app_dir(app: &AppHandle) -> Res<PathBuf> {
    Ok(app.path().data_dir().map_err(err)?.join("Fixer"))
}

#[derive(Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
struct Settings {
    recent_vaults: Vec<String>,
}

fn load_settings(app: &AppHandle) -> Res<Settings> {
    Ok(std::fs::read(app_dir(app)?.join("settings.json"))
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default())
}

fn remember_vault(app: &AppHandle, path: &Path) -> Res<()> {
    let mut s = load_settings(app)?;
    let p = path.to_string_lossy().into_owned();
    s.recent_vaults.retain(|v| *v != p);
    s.recent_vaults.insert(0, p);
    s.recent_vaults.truncate(10);
    let dir = app_dir(app)?;
    std::fs::create_dir_all(&dir).map_err(err)?;
    std::fs::write(dir.join("settings.json"), serde_json::to_vec_pretty(&s).unwrap()).map_err(err)
}

#[derive(Clone)]
struct Session {
    vault: vault::Vault,
    index_dir: PathBuf,
}

type Current = Mutex<Option<Session>>;

fn session(state: &State<Current>) -> Res<Session> {
    state.lock().unwrap().clone().ok_or_else(|| "No vault is open.".into())
}

fn start(app: &AppHandle, state: &State<Current>, v: vault::Vault) -> Res<vault::Vault> {
    let index_dir = app_dir(app)?.join(&v.id);
    let mut index = index::Index::open(&index_dir)?;
    if index.stale {
        // ponytail: rebuilds on the main thread; move to a background task if big vaults stall here.
        index.rebuild(&v.path)?;
    }
    remember_vault(app, &v.path)?;
    *state.lock().unwrap() = Some(Session { vault: v.clone(), index_dir });
    Ok(v)
}

#[tauri::command]
fn recent_vaults(app: AppHandle) -> Res<Vec<String>> {
    let s = load_settings(&app)?;
    Ok(s.recent_vaults.into_iter().filter(|p| Path::new(p).join(vault::FIXER_DIR).exists()).collect())
}

#[tauri::command]
fn create_vault(app: AppHandle, state: State<Current>, path: String) -> Res<vault::Vault> {
    let v = vault::create(Path::new(&path))?;
    start(&app, &state, v)
}

#[tauri::command]
fn open_vault(app: AppHandle, state: State<Current>, path: String) -> Res<vault::Vault> {
    let v = vault::open(Path::new(&path))?;
    start(&app, &state, v)
}

#[tauri::command]
async fn list_assets(state: State<'_, Current>) -> Res<Vec<index::Asset>> {
    index::Index::open(&session(&state)?.index_dir)?.list()
}

#[derive(Serialize, Clone)]
struct Progress {
    done: usize,
    total: usize,
}

#[tauri::command]
async fn import_folder(app: AppHandle, state: State<'_, Current>, source: String) -> Res<import::Report> {
    let s = session(&state)?;
    tauri::async_runtime::spawn_blocking(move || {
        let index = index::Index::open(&s.index_dir)?;
        import::import(&s.vault.path, &index, Path::new(&source), |done, total| {
            let _ = app.emit("import-progress", Progress { done, total });
        })
    })
    .await
    .map_err(err)?
}

#[tauri::command]
async fn rebuild_index(state: State<'_, Current>) -> Res<usize> {
    let s = session(&state)?;
    tauri::async_runtime::spawn_blocking(move || index::Index::open(&s.index_dir)?.rebuild(&s.vault.path))
        .await
        .map_err(err)?
}

/// Sidecar first, then the index: if the sidecar can't be written, nothing changes.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct RollItem {
    #[serde(flatten)]
    roll: roll::Roll,
    count: i64,
}

/// One change applied to every selected photo.
#[derive(serde::Deserialize)]
#[serde(tag = "kind", content = "value", rename_all = "camelCase")]
enum Edit {
    Rating(i32),
    Favorite(bool),
    /// Display name only; the file keeps its name.
    Title(String),
    /// dc:description.
    Caption(String),
    AddTags(Vec<String>),
    RemoveTags(Vec<String>),
    AddToCollection(String),
    RemoveFromCollection(String),
}

#[tauri::command]
async fn preview(state: State<'_, Current>, id: i64) -> Res<String> {
    let s = session(&state)?;
    let index = index::Index::open(&s.index_dir)?;
    let photo = s.vault.path.join(index.path_of(id)?);
    let sc = sidecar::read_or_new(&photo)?;
    Ok(index.preview(&photo, &sc.hash)?.to_string_lossy().into())
}

#[tauri::command]
async fn edit_assets(state: State<'_, Current>, ids: Vec<i64>, edit: Edit) -> Res<()> {
    let s = session(&state)?;
    let index = index::Index::open(&s.index_dir)?;
    for id in ids {
        let photo = s.vault.path.join(index.path_of(id)?);
        let mut sc = sidecar::read_or_new(&photo)?;
        match &edit {
            Edit::Rating(n) => sc.rating = (*n).clamp(0, 5),
            Edit::Favorite(f) => sc.favorite = *f,
            Edit::Title(t) => sc.title = t.trim().into(),
            Edit::Caption(t) => sc.caption = t.trim().into(),
            Edit::AddTags(tags) => {
                for t in tags.iter().map(|t| tag_path(t)).filter(|t| !t.is_empty()) {
                    if !sc.tags.contains(&t) {
                        sc.tags.push(t);
                    }
                }
            }
            Edit::RemoveTags(tags) => sc.tags.retain(|t| !tags.contains(t)),
            Edit::AddToCollection(c) => {
                if !sc.collections.contains(c) {
                    sc.collections.push(c.clone());
                }
            }
            Edit::RemoveFromCollection(c) => sc.collections.retain(|x| x != c),
        }
        sidecar::write(&photo, &sc)?;
        index.reindex(&s.vault.path, &photo)?;
    }
    Ok(())
}

/// Accept or reject waiting suggestions on every selected photo: all of them, or only
/// those of one kind and value (`tag`/`dusk`). Sidecar first, then the index.
#[tauri::command]
async fn review_suggestions(
    state: State<'_, Current>,
    ids: Vec<i64>,
    accept: bool,
    kind: Option<String>,
    value: Option<String>,
) -> Res<()> {
    let s = session(&state)?;
    let index = index::Index::open(&s.index_dir)?;
    let pick = |x: &sidecar::Suggestion| {
        kind.as_ref().is_none_or(|k| *k == x.kind) && value.as_ref().is_none_or(|v| *v == x.value)
    };
    for id in ids {
        let photo = s.vault.path.join(index.path_of(id)?);
        let mut sc = sidecar::read_or_new(&photo)?;
        if accept { sc.accept(pick) } else { sc.reject(pick) }
        sidecar::write(&photo, &sc)?;
        index.reindex(&s.vault.path, &photo)?;
    }
    Ok(())
}

/// ` Places | Boston ` → `Places|Boston`.
pub(crate) fn tag_path(t: &str) -> String {
    t.split('|').map(str::trim).filter(|p| !p.is_empty()).collect::<Vec<_>>().join("|")
}

#[tauri::command]
async fn list_collections(state: State<'_, Current>) -> Res<Vec<collection::Collection>> {
    collection::load_all(&session(&state)?.vault.path)
}

#[tauri::command]
async fn save_collection(state: State<'_, Current>, collection: collection::Collection) -> Res<collection::Collection> {
    collection::save(&session(&state)?.vault.path, collection)
}

#[tauri::command]
async fn list_rolls(state: State<'_, Current>) -> Res<Vec<RollItem>> {
    let s = session(&state)?;
    let counts = index::Index::open(&s.index_dir)?.roll_counts()?;
    let mut rolls: Vec<_> = roll::load_all(&s.vault.path)?
        .into_values()
        .map(|r| RollItem { count: counts.get(&r.id).copied().unwrap_or(0), roll: r })
        .collect();
    // Newest first, by when shot, else by folder (which starts with the import date).
    rolls.sort_by(|a, b| (&b.roll.shot_from, &b.roll.folder).cmp(&(&a.roll.shot_from, &a.roll.folder)));
    Ok(rolls)
}

/// Roll file first, then every frame's index row (they inherit from it).
#[tauri::command]
async fn update_roll(state: State<'_, Current>, roll: roll::Roll) -> Res<()> {
    let s = session(&state)?;
    roll::save(&s.vault.path, &roll)?;
    let index = index::Index::open(&s.index_dir)?;
    for p in index.roll_paths(&roll.id)? {
        index.reindex(&s.vault.path, &s.vault.path.join(p))?;
    }
    Ok(())
}

/// Per-frame overrides; empty clears one back to the roll's value. Sidecar first.
#[tauri::command]
async fn update_frame(
    state: State<'_, Current>,
    id: i64,
    shot_date: String,
    camera: String,
    lens: String,
) -> Res<()> {
    if !roll::valid_date(&shot_date, true) {
        return Err(format!("“{shot_date}” is not a date. Use 2026-08-14 or 2026-08-14T10:30."));
    }
    let s = session(&state)?;
    let index = index::Index::open(&s.index_dir)?;
    let photo = s.vault.path.join(index.path_of(id)?);
    let mut sc = sidecar::read_or_new(&photo)?;
    (sc.shot_date, sc.camera, sc.lens) = (shot_date, camera.trim().into(), lens.trim().into());
    sidecar::write(&photo, &sc)?;
    index.reindex(&s.vault.path, &photo)
}

/// "Make a roll": every photo folder of an import becomes a roll, named after its folder.
#[tauri::command]
async fn mark_folder_as_roll(state: State<'_, Current>, folder: String) -> Res<usize> {
    let s = session(&state)?;
    let index = index::Index::open(&s.index_dir)?;
    let root = s.vault.path.join(&folder);
    if !root.starts_with(&s.vault.path) || folder.contains("..") {
        return Err("Not a vault folder.".into());
    }
    let mut dirs: Vec<PathBuf> =
        vault::walk(&root)?.iter().filter_map(|f| Some(f.parent()?.to_path_buf())).collect();
    dirs.dedup();
    let mut made = 0;
    for d in dirs {
        let rel = index::rel_path(&s.vault.path, &d);
        let name = d.file_name().unwrap().to_string_lossy().into_owned();
        // Folders already on a roll, or with no photos, are skipped.
        if roll::make(&s.vault.path, &index, &rel, &name).is_ok() {
            made += 1;
        }
    }
    Ok(made)
}

#[tauri::command]
async fn get_kit(state: State<'_, Current>) -> Res<kit::Kit> {
    kit::load(&session(&state)?.vault.path)
}

#[tauri::command]
async fn save_kit(state: State<'_, Current>, kit: kit::Kit) -> Res<()> {
    kit::save(&session(&state)?.vault.path, &kit)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AiInfo {
    #[serde(flatten)]
    settings: ai::Settings,
    /// Whether a key is saved; the key itself never goes to the page.
    has_key: bool,
    models: Vec<AiModel>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AiModel {
    id: &'static str,
    label: &'static str,
    /// Rough cost of a 36-frame roll.
    per_roll: f64,
}

#[tauri::command]
async fn get_ai(state: State<'_, Current>) -> Res<AiInfo> {
    let s = session(&state)?;
    let models = ai::MODELS.iter().map(|m| AiModel { id: m.id, label: m.label, per_roll: ai::estimate(m.id, 36) }).collect();
    Ok(AiInfo { settings: ai::load(&s.index_dir), has_key: ai::key().is_some(), models })
}

#[tauri::command]
async fn save_ai(state: State<'_, Current>, settings: ai::Settings) -> Res<()> {
    ai::save(&session(&state)?.index_dir, &settings)
}

#[tauri::command]
async fn set_api_key(key: String) -> Res<()> {
    ai::set_key(&key)
}

/// Frames a run would send: those with no suggestions yet, or all of them with `again`.
fn to_suggest(s: &Session, ids: &[i64], again: bool) -> Res<Vec<(i64, PathBuf)>> {
    let index = index::Index::open(&s.index_dir)?;
    let mut out = Vec::new();
    for &id in ids {
        let photo = s.vault.path.join(index.path_of(id)?);
        if again || sidecar::read_or_new(&photo)?.suggestions.is_empty() {
            out.push((id, photo));
        }
    }
    Ok(out)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Estimate {
    frames: usize,
    dollars: f64,
    model: &'static str,
    /// Why a run can't start yet, if it can't.
    blocked: Option<&'static str>,
}

#[tauri::command]
async fn suggest_estimate(state: State<'_, Current>, ids: Vec<i64>, again: bool) -> Res<Estimate> {
    let s = session(&state)?;
    let ai = ai::load(&s.index_dir);
    let frames = to_suggest(&s, &ids, again)?.len();
    let blocked = if !ai.enabled {
        Some("AI suggestions are off. Turn them on in AI settings.")
    } else if ai::key().is_none() {
        Some("No API key yet. Add one in AI settings.")
    } else {
        None
    };
    Ok(Estimate { frames, dollars: ai::estimate(&ai.model, frames), model: ai::model(&ai.model).label, blocked })
}

static CANCEL: AtomicBool = AtomicBool::new(false);

#[tauri::command]
fn cancel_suggest() {
    CANCEL.store(true, Ordering::Relaxed);
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct SuggestProgress {
    done: usize,
    total: usize,
    id: i64,
    /// The frame's waiting suggestions after this run.
    suggestions: Vec<sidecar::Suggestion>,
    error: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SuggestReport {
    done: usize,
    failed: usize,
    /// The first error, as an example.
    error: Option<String>,
    cancelled: bool,
}

/// Ask Claude about each frame, four at a time. Each answer goes into the frame's
/// sidecar as waiting suggestions, then the index.
#[tauri::command]
async fn suggest(app: AppHandle, state: State<'_, Current>, ids: Vec<i64>, again: bool) -> Res<SuggestReport> {
    let s = session(&state)?;
    let settings = ai::load(&s.index_dir);
    if !settings.enabled {
        return Err("AI suggestions are off.".into());
    }
    let key = ai::key().ok_or("No API key yet. Add one in AI settings.")?;
    let frames = to_suggest(&s, &ids, again)?;
    let collections = collection::load_all(&s.vault.path)?;
    let vocabulary = if settings.send_tags {
        let mut counts = std::collections::HashMap::<String, usize>::new();
        for a in index::Index::open(&s.index_dir)?.list()? {
            for t in a.tags {
                *counts.entry(t).or_default() += 1;
            }
        }
        let mut v: Vec<_> = counts.into_iter().collect();
        v.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
        v.into_iter().take(200).map(|(t, _)| t).collect()
    } else {
        Vec::new()
    };
    CANCEL.store(false, Ordering::Relaxed);
    let shared = std::sync::Arc::new((s, settings, key, collections, vocabulary, reqwest::Client::new()));
    let limit = std::sync::Arc::new(tokio::sync::Semaphore::new(4));
    let total = frames.len();
    let done = std::sync::Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let mut tasks = Vec::new();
    for (id, photo) in frames {
        let (shared, limit, done, app) = (shared.clone(), limit.clone(), done.clone(), app.clone());
        tasks.push(tauri::async_runtime::spawn(async move {
            let _slot = limit.acquire().await.unwrap();
            if CANCEL.load(Ordering::Relaxed) {
                return None;
            }
            let (s, settings, key, collections, vocabulary, client) = &*shared;
            let r = suggest_one(s, settings, key, collections, vocabulary, client, &photo).await;
            let n = done.fetch_add(1, Ordering::Relaxed) + 1;
            let (suggestions, error) = match r {
                Ok(list) => (list, None),
                Err(e) => (Vec::new(), Some(e)),
            };
            let _ = app.emit("suggest-progress", SuggestProgress { done: n, total, id, suggestions, error: error.clone() });
            Some(error)
        }));
    }
    let mut report = SuggestReport { done: 0, failed: 0, error: None, cancelled: false };
    for t in tasks {
        match t.await.map_err(err)? {
            None => report.cancelled = true,
            Some(None) => report.done += 1,
            Some(Some(e)) => {
                report.failed += 1;
                report.error.get_or_insert(e);
            }
        }
    }
    Ok(report)
}

async fn suggest_one(
    s: &Session,
    settings: &ai::Settings,
    key: &str,
    collections: &[collection::Collection],
    vocabulary: &[String],
    client: &reqwest::Client,
    photo: &Path,
) -> Res<Vec<sidecar::Suggestion>> {
    let sc = sidecar::read_or_new(photo)?;
    let roll = if sc.roll_id.is_empty() { None } else { roll::load(&s.vault.path, &sc.roll_id)? };
    let ctx = ai::Context {
        stock: roll.map(|r| r.stock).unwrap_or_default(),
        collections: collections
            .iter()
            .filter(|c| sc.collections.contains(&c.id))
            .map(|c| if c.place.is_empty() { c.name.clone() } else { format!("{} ({})", c.name, c.place) })
            .collect(),
        tags: sc.tags.clone(),
        avoid: sc.suggestions.iter().map(|x| x.value.clone()).collect(),
        vocabulary: vocabulary.to_vec(),
    };
    // A small copy with no metadata: ImageIO writes only the pixels.
    let hex = sc.hash.trim_start_matches("blake3:");
    let jpeg = s.index_dir.join("ai").join(format!("{hex}.jpg"));
    if !jpeg.exists() {
        std::fs::create_dir_all(jpeg.parent().unwrap()).map_err(err)?;
        media::thumbnail(photo, &jpeg, 1024)?;
    }
    let bytes = std::fs::read(&jpeg).map_err(err)?;
    let body = ai::call(client, key, &ai::request(&settings.model, &bytes, &ctx)).await?;
    let now = chrono::Utc::now().format("%Y-%m-%dT%H:%M:%SZ").to_string();
    let new = ai::parse(&body, &settings.model, &now, &ctx)?;
    // Re-read: the user may have edited the frame while Claude was looking at it.
    let mut sc = sidecar::read_or_new(photo)?;
    sc.suggestions.extend(new);
    sidecar::write(photo, &sc)?;
    index::Index::open(&s.index_dir)?.reindex(&s.vault.path, photo)?;
    Ok(sc.pending().cloned().collect())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Current::default())
        // The stock Edit menu's Select All swallows ⌘A before the page sees it, so ours
        // sends an event instead: the page selects text in a field, or every photo.
        .menu(|app| {
            use tauri::menu::{Menu, MenuItem, PredefinedMenuItem as P, Submenu};
            let all = MenuItem::with_id(app, "select-all", "Select All", true, Some("CmdOrCtrl+A"))?;
            let edit = Submenu::with_items(app, "Edit", true, &[
                &P::undo(app, None)?, &P::redo(app, None)?, &P::separator(app)?,
                &P::cut(app, None)?, &P::copy(app, None)?, &P::paste(app, None)?, &all,
            ])?;
            let menu = Menu::default(app)?;
            if let Some(old) = menu.items()?.into_iter().find(|i| i.as_submenu().is_some_and(|s| s.text().is_ok_and(|t| t == "Edit"))) {
                menu.remove(&old)?;
            }
            menu.insert(&edit, 1)?;
            Ok(menu)
        })
        .on_menu_event(|app, e| {
            if e.id() == "select-all" {
                let _ = app.emit("select-all", ());
            }
        })
        .invoke_handler(tauri::generate_handler![
            recent_vaults,
            create_vault,
            open_vault,
            list_assets,
            import_folder,
            rebuild_index,
            edit_assets,
            review_suggestions,
            preview,
            list_collections,
            save_collection,
            list_rolls,
            update_roll,
            update_frame,
            mark_folder_as_roll,
            get_kit,
            save_kit,
            get_ai,
            save_ai,
            set_api_key,
            suggest_estimate,
            suggest,
            cancel_suggest
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
