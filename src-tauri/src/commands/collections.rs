use super::on_library;
use crate::error::Result;
use crate::state::AppState;
use crate::vault::collection::Collection;
use tauri::State;

#[tauri::command]
pub async fn list_collections(state: State<'_, AppState>) -> Result<Vec<Collection>> {
    on_library(&state, |library| library.collections()).await
}

/// Save a collection; a new one (no id yet) gets one. Returns what was saved.
#[tauri::command]
pub async fn save_collection(state: State<'_, AppState>, collection: Collection) -> Result<Collection> {
    on_library(&state, move |library| library.save_collection(collection)).await
}
