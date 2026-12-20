use crate::error::Result;
use crate::library::Library;
use crate::recent_vaults;
use crate::state::AppState;
use crate::vault::Vault;
use std::path::PathBuf;
use tauri::State;
use tauri::async_runtime::spawn_blocking;

#[tauri::command]
pub fn recent_vaults(state: State<AppState>) -> Vec<String> {
    recent_vaults::list(state.app_dir())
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
pub async fn create_vault(state: State<'_, AppState>, path: String) -> Result<Vault> {
    start(&state, PathBuf::from(path), Vault::create).await
}

#[tauri::command]
pub async fn open_vault(state: State<'_, AppState>, path: String) -> Result<Vault> {
    start(&state, PathBuf::from(path), Vault::open).await
}

/// Open the library (building its index the first time on this Mac) and make it current.
async fn start(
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
    state.set_library(library);
    Ok(vault)
}
