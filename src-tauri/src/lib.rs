mod import;
mod index;
mod media;
mod sidecar;
mod vault;

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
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
    index::Index::open(&index_dir)?;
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
#[tauri::command]
async fn toggle_favorite(state: State<'_, Current>, id: i64) -> Res<bool> {
    let s = session(&state)?;
    let index = index::Index::open(&s.index_dir)?;
    let photo = s.vault.path.join(index.path_of(id)?);
    let mut sc = match sidecar::read(&photo)? {
        Some(sc) => sc,
        None => sidecar::Sidecar {
            hash: import::hash_file(&photo)?,
            original_filename: photo.file_name().unwrap().to_string_lossy().into_owned(),
            ..Default::default()
        },
    };
    sc.favorite = !sc.favorite;
    sidecar::write(&photo, &sc)?;
    index.set_favorite(id, sc.favorite)?;
    Ok(sc.favorite)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Current::default())
        .invoke_handler(tauri::generate_handler![
            recent_vaults,
            create_vault,
            open_vault,
            list_assets,
            import_folder,
            rebuild_index,
            toggle_favorite
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
