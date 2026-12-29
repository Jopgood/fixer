use super::on_library;
use crate::error::Result;
use crate::index::Asset;
use crate::state::AppState;
use crate::vault::edit::Edit;
use crate::vault::review::Before;
use crate::vault::suggestion::Pick;
use tauri::State;

#[tauri::command]
pub async fn edit_assets(state: State<'_, AppState>, ids: Vec<i64>, edit: Edit) -> Result<Vec<Asset>> {
    on_library(&state, move |library| library.edit_assets(&ids, &edit)).await
}

#[tauri::command]
pub async fn undecide_photos(state: State<'_, AppState>, photos: Vec<Before>) -> Result<Vec<Asset>> {
    on_library(&state, move |library| library.undecide_photos(&photos)).await
}

#[tauri::command]
pub async fn review_suggestions(
    state: State<'_, AppState>,
    ids: Vec<i64>,
    accept: bool,
    kind: Option<String>,
    value: Option<String>,
) -> Result<Vec<Asset>> {
    let pick = Pick { kind: kind.map(Into::into), value };
    on_library(&state, move |library| library.review_suggestions(&ids, accept, &pick)).await
}
