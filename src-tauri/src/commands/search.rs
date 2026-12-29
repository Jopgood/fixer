use super::on_library;
use crate::error::{Error, Result};
use crate::search::{self, Clip};
use crate::state::AppState;
use serde::Serialize;
use std::sync::Arc;
use std::sync::atomic::Ordering;
use tauri::async_runtime::spawn_blocking;
use tauri::{AppHandle, Emitter, Manager, Runtime, State};

const DOWNLOAD_PROGRESS: &str = "smart-search-download";
const EMBED_PROGRESS: &str = "embed-progress";

#[derive(Serialize, Clone)]
pub(super) struct Progress<T> {
    pub done: T,
    pub total: T,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SmartSearchInfo {
    installed: bool,
    download_bytes: u64,
}

#[tauri::command]
pub fn smart_search_info(state: State<AppState>) -> SmartSearchInfo {
    SmartSearchInfo {
        installed: search::installed(&search::model_dir(state.app_dir())),
        download_bytes: search::download_bytes(),
    }
}

#[tauri::command]
pub async fn install_smart_search<R: Runtime>(app: AppHandle<R>, state: State<'_, AppState>) -> Result<()> {
    if state.installing.swap(true, Ordering::AcqRel) {
        return Err(Error::Search("Smart search is already downloading.".into()));
    }
    let result = search::install(&search::model_dir(state.app_dir()), |done, total| {
        let _ = app.emit(DOWNLOAD_PROGRESS, Progress { done, total });
    })
    .await;
    state.installing.store(false, Ordering::Release);
    result
}

#[tauri::command]
pub async fn remove_smart_search(state: State<'_, AppState>) -> Result<()> {
    state.forget_clip();
    let dir = search::model_dir(state.app_dir());
    spawn_blocking(move || search::remove(&dir)).await?
}

#[tauri::command]
pub async fn embed_photos<R: Runtime>(app: AppHandle<R>, state: State<'_, AppState>) -> Result<usize> {
    if state.embedding.swap(true, Ordering::AcqRel) {
        return Ok(0);
    }
    let result = async {
        let clip = load_clip(&app).await?;
        on_library(&state, move |library| {
            library.embed_photos(&clip, |done, total| {
                let _ = app.emit(EMBED_PROGRESS, Progress { done, total });
            })
        })
        .await
    }
    .await;
    state.embedding.store(false, Ordering::Release);
    result
}

#[tauri::command]
pub async fn smart_scores<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, AppState>,
    text: String,
) -> Result<Vec<(i64, f32)>> {
    let clip = load_clip(&app).await?;
    on_library(&state, move |library| library.smart_scores(&clip, &text)).await
}

/// The first load reads the model from disk, so it runs on a blocking thread.
async fn load_clip<R: Runtime>(app: &AppHandle<R>) -> Result<Arc<Clip>> {
    let app = app.clone();
    spawn_blocking(move || app.state::<AppState>().clip()).await?
}
