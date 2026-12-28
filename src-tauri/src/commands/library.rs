use super::on_library;
use crate::error::Result;
use crate::index::Asset;
use crate::library::{ImportReport, SyncReport};
use crate::state::AppState;
use serde::Serialize;
use std::path::Path;
use tauri::{AppHandle, Emitter, Runtime, State};

const IMPORT_PROGRESS: &str = "import-progress";

#[derive(Serialize, Clone)]
struct Progress {
    done: usize,
    total: usize,
}

#[tauri::command]
pub async fn list_assets(state: State<'_, AppState>) -> Result<Vec<Asset>> {
    on_library(&state, |library| library.assets()).await
}

#[tauri::command]
pub async fn import_folder<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, AppState>,
    source: String,
    bring_back: bool,
) -> Result<ImportReport> {
    on_library(&state, move |library| {
        library.import(Path::new(&source), bring_back, |done, total| {
            // Progress is only for show; a missed update changes nothing.
            let _ = app.emit(IMPORT_PROGRESS, Progress { done, total });
        })
    })
    .await
}

#[tauri::command]
pub async fn rebuild_index(state: State<'_, AppState>) -> Result<usize> {
    on_library(&state, |library| library.rebuild()).await
}

#[tauri::command]
pub async fn sync_vault<R: Runtime>(app: AppHandle<R>, state: State<'_, AppState>) -> Result<SyncReport> {
    let library = state.library()?;
    let syncing = app.clone();
    let report = on_library(&state, move |library| crate::watch::sync(&syncing, library, true)).await?;
    crate::watch::settle_all(app, std::sync::Arc::downgrade(&library));
    Ok(report)
}

#[tauri::command]
pub async fn preview(state: State<'_, AppState>, id: i64) -> Result<String> {
    on_library(&state, move |library| Ok(library.preview(id)?.to_string_lossy().into_owned())).await
}

#[tauri::command]
pub async fn full_preview(state: State<'_, AppState>, id: i64) -> Result<String> {
    on_library(&state, move |library| Ok(library.full_preview(id)?.to_string_lossy().into_owned())).await
}
