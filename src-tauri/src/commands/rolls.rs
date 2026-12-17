use super::on_library;
use crate::error::Result;
use crate::library::RollWithCount;
use crate::state::AppState;
use crate::vault::roll::Roll;
use tauri::State;

#[tauri::command]
pub async fn list_rolls(state: State<'_, AppState>) -> Result<Vec<RollWithCount>> {
    on_library(&state, |library| library.rolls()).await
}

#[tauri::command]
pub async fn update_roll(state: State<'_, AppState>, roll: Roll) -> Result<()> {
    on_library(&state, move |library| library.update_roll(&roll)).await
}

/// "Make a roll" from an import's folder. Returns how many rolls were made.
#[tauri::command]
pub async fn mark_folder_as_roll(state: State<'_, AppState>, folder: String) -> Result<usize> {
    on_library(&state, move |library| library.mark_folder_as_roll(&folder)).await
}
