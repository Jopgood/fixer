use crate::error::Result;
use crate::library::Library;
use crate::recent_vaults;
use crate::state::AppState;
use crate::vault::Vault;
use std::path::PathBuf;
use tauri::async_runtime::spawn_blocking;
use tauri::{AppHandle, Runtime, State};

#[tauri::command]
pub async fn recent_vaults(state: State<'_, AppState>) -> Result<Vec<String>> {
    let app_dir = state.app_dir().to_path_buf();
    Ok(spawn_blocking(move || recent_vaults::list(&app_dir)).await?)
}

#[tauri::command]
pub fn forget_recent_vault(state: State<AppState>, path: String) -> Result<Vec<String>> {
    recent_vaults::forget(state.app_dir(), &path)?;
    Ok(recent_vaults::list(state.app_dir()))
}

#[tauri::command]
pub fn reveal_in_finder(path: String) -> Result<()> {
    crate::finder::reveal(&PathBuf::from(path))
}

#[tauri::command]
pub async fn create_vault<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, AppState>,
    path: String,
) -> Result<Vault> {
    start(&app, &state, PathBuf::from(path), Vault::create).await
}

#[tauri::command]
pub async fn open_vault<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, AppState>,
    path: String,
) -> Result<Vault> {
    start(&app, &state, PathBuf::from(path), Vault::open).await
}

/// Open the library and make it current. The page syncs it once it's showing.
async fn start<R: Runtime>(
    app: &AppHandle<R>,
    state: &AppState,
    path: PathBuf,
    make: fn(&std::path::Path) -> Result<Vault>,
) -> Result<Vault> {
    let app_dir = state.app_dir().to_path_buf();
    let library = spawn_blocking(move || {
        let vault = make(&path)?;
        let library = Library::open(vault.clone(), &app_dir.join(&vault.id))?;
        recent_vaults::remember(&app_dir, &vault.path)?;
        Ok::<_, crate::error::Error>(library)
    })
    .await??;
    let vault = library.vault().clone();
    let library = std::sync::Arc::new(library);
    state.set_library(library.clone(), crate::watch::start(app, &library));
    crate::auto_sync::start(app.clone(), std::sync::Arc::downgrade(&library));
    Ok(vault)
}
