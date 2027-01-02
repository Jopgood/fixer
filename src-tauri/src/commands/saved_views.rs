use super::on_library;
use crate::error::Result;
use crate::state::AppState;
use crate::vault::saved_view::SavedView;
use tauri::State;

#[tauri::command]
pub async fn list_saved_views(state: State<'_, AppState>) -> Result<Vec<SavedView>> {
    on_library(&state, |library| library.saved_views()).await
}

#[tauri::command]
pub async fn save_view(state: State<'_, AppState>, view: SavedView) -> Result<SavedView> {
    on_library(&state, move |library| library.save_view(view)).await
}

#[tauri::command]
pub async fn rename_saved_view(state: State<'_, AppState>, id: String, name: String) -> Result<SavedView> {
    on_library(&state, move |library| library.rename_saved_view(&id, name)).await
}

#[tauri::command]
pub async fn remove_saved_view(state: State<'_, AppState>, id: String) -> Result<SavedView> {
    on_library(&state, move |library| library.remove_saved_view(&id)).await
}
