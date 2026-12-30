use super::on_library;
use crate::error::Result;
use crate::library::DeleteReport;
use crate::state::AppState;
use crate::vault::recently_deleted::RecentlyDeleted;
use tauri::State;

#[tauri::command]
pub async fn delete_for_good(state: State<'_, AppState>, ids: Vec<i64>) -> Result<DeleteReport> {
    on_library(&state, move |library| library.delete_for_good(&ids)).await
}

#[tauri::command]
pub async fn delete_original(state: State<'_, AppState>, id: i64) -> Result<DeleteReport> {
    on_library(&state, move |library| library.delete_original(id)).await
}

#[tauri::command]
pub async fn get_recently_deleted(state: State<'_, AppState>) -> Result<RecentlyDeleted> {
    on_library(&state, |library| Ok(library.recently_deleted())).await
}

#[tauri::command]
pub async fn save_recently_deleted(state: State<'_, AppState>, settings: RecentlyDeleted) -> Result<()> {
    on_library(&state, move |library| library.save_recently_deleted(&settings)).await
}
