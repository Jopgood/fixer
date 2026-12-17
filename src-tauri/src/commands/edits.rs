use super::on_library;
use crate::error::Result;
use crate::library::FrameOverrides;
use crate::state::AppState;
use crate::vault::edit::Edit;
use crate::vault::suggestion::Pick;
use tauri::State;

#[tauri::command]
pub async fn edit_assets(state: State<'_, AppState>, ids: Vec<i64>, edit: Edit) -> Result<()> {
    on_library(&state, move |library| library.edit_assets(&ids, &edit)).await
}

/// Accept or reject waiting suggestions: all of them, or only one kind and value.
#[tauri::command]
pub async fn review_suggestions(
    state: State<'_, AppState>,
    ids: Vec<i64>,
    accept: bool,
    kind: Option<String>,
    value: Option<String>,
) -> Result<()> {
    let pick = Pick { kind: kind.map(Into::into), value };
    on_library(&state, move |library| library.review_suggestions(&ids, accept, &pick)).await
}

/// A frame's own date, camera and lens; empty clears one back to the roll's.
#[tauri::command]
pub async fn update_frame(
    state: State<'_, AppState>,
    id: i64,
    shot_date: String,
    camera: String,
    lens: String,
) -> Result<()> {
    let frame = FrameOverrides { shot_date, camera, lens };
    on_library(&state, move |library| library.update_frame(id, frame)).await
}
