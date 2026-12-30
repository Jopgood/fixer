use super::on_library;
use crate::error::Result;
use crate::library::Storage;
use crate::state::AppState;
use tauri::State;

#[tauri::command]
pub async fn get_storage(state: State<'_, AppState>) -> Result<Storage> {
    on_library(&state, |library| library.storage()).await
}

#[tauri::command]
pub async fn clear_pictures(state: State<'_, AppState>) -> Result<()> {
    on_library(&state, |library| library.clear_pictures()).await
}

#[tauri::command]
pub async fn clear_old_vaults(state: State<'_, AppState>) -> Result<()> {
    on_library(&state, |library| library.clear_old_vaults()).await
}

#[tauri::command]
pub async fn count_deletions(state: State<'_, AppState>, source_id: String) -> Result<usize> {
    on_library(&state, move |library| library.deletions_from(&source_id)).await
}

#[tauri::command]
pub async fn forget_deletions(state: State<'_, AppState>) -> Result<()> {
    on_library(&state, |library| library.forget_deletions()).await
}
