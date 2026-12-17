use super::on_library;
use crate::error::Result;
use crate::state::AppState;
use crate::vault::kit::Kit;
use tauri::State;

#[tauri::command]
pub async fn get_kit(state: State<'_, AppState>) -> Result<Kit> {
    on_library(&state, |library| library.kit()).await
}

#[tauri::command]
pub async fn save_kit(state: State<'_, AppState>, kit: Kit) -> Result<()> {
    on_library(&state, move |library| library.save_kit(&kit)).await
}
