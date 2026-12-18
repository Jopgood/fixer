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

#[tauri::command]
pub async fn make_roll(state: State<'_, AppState>, folder: String) -> Result<Roll> {
    on_library(&state, move |library| library.make_roll(&folder)).await
}
