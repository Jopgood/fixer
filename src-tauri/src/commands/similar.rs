use super::on_library;
use super::search::Progress;
use crate::error::Result;
use crate::library::Similar;
use crate::state::AppState;
use tauri::{AppHandle, Emitter, Runtime, State};

const PROGRESS: &str = "similar-progress";

#[tauri::command]
pub async fn similar_photos<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, AppState>,
    ids: Vec<i64>,
) -> Result<Similar> {
    on_library(&state, move |library| {
        library.similar(&ids, |done, total| {
            let _ = app.emit(PROGRESS, Progress { done, total });
        })
    })
    .await
}
