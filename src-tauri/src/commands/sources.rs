use super::library::{IMPORT_PROGRESS, emit_progress};
use super::on_library;
use crate::error::Result;
use crate::index::Asset;
use crate::library::{
    CopiedFrom, Copies, CopyReport, FolderScan, ImportOptions, ImportReport, LinkedPhotos, Links, NewFolder,
    ReplaceReport, SourcePreview, SourceState, Sync,
};
use crate::state::AppState;
use crate::vault::source::Source;
use std::path::Path;
use tauri::{AppHandle, Runtime, State};

const SCAN_PROGRESS: &str = "scan-progress";

#[tauri::command]
pub async fn scan_folder<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, AppState>,
    path: String,
) -> Result<FolderScan> {
    on_library(&state, move |library| {
        library.scan_folder(Path::new(&path), emit_progress(app, SCAN_PROGRESS))
    })
    .await
}

#[tauri::command]
pub async fn preview_source<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, AppState>,
    id: String,
    count: usize,
) -> Result<SourcePreview> {
    on_library(&state, move |library| library.preview_source(&id, count, emit_progress(app, SCAN_PROGRESS)))
        .await
}

#[tauri::command]
pub async fn get_copies(state: State<'_, AppState>, id: String) -> Result<Copies> {
    on_library(&state, move |library| library.copies(&id)).await
}

#[tauri::command]
pub async fn replace_copies<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, AppState>,
    id: String,
) -> Result<ReplaceReport> {
    on_library(&state, move |library| library.replace_copies(&id, emit_progress(app, IMPORT_PROGRESS))).await
}

#[tauri::command]
pub async fn get_links(state: State<'_, AppState>, photos: LinkedPhotos) -> Result<Links> {
    on_library(&state, move |library| library.links(&photos)).await
}

#[tauri::command]
pub async fn copy_links<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, AppState>,
    photos: LinkedPhotos,
) -> Result<CopyReport> {
    on_library(&state, move |library| library.copy_links(&photos, emit_progress(app, IMPORT_PROGRESS))).await
}

#[tauri::command]
pub async fn set_source_linked(state: State<'_, AppState>, id: String, linked: bool) -> Result<SourceState> {
    on_library(&state, move |library| library.set_linked(&id, linked)).await
}

#[tauri::command]
pub async fn get_copied_from(state: State<'_, AppState>, id: i64) -> Result<Option<CopiedFrom>> {
    on_library(&state, move |library| library.copied_from(id)).await
}

/// Not async, so it takes effect before a scan the page asks for next.
#[tauri::command]
pub fn stop_scan(state: State<AppState>) -> Result<()> {
    state.library()?.stop_scan();
    Ok(())
}

#[tauri::command]
pub async fn folder_thumb(state: State<'_, AppState>, path: String) -> Result<String> {
    on_library(&state, move |library| {
        Ok(library.folder_thumb(Path::new(&path))?.to_string_lossy().into_owned())
    })
    .await
}

#[tauri::command]
pub async fn new_folder(state: State<'_, AppState>, path: String) -> Result<NewFolder> {
    on_library(&state, move |library| library.new_folder(Path::new(&path))).await
}

#[tauri::command]
pub async fn list_sources(state: State<'_, AppState>) -> Result<Vec<SourceState>> {
    on_library(&state, |library| library.sources()).await
}

#[tauri::command]
pub async fn save_source(state: State<'_, AppState>, source: Source) -> Result<SourceState> {
    on_library(&state, move |library| library.save_source(source)).await
}

#[tauri::command]
pub async fn remove_source(state: State<'_, AppState>, id: String, forget: bool) -> Result<()> {
    on_library(&state, move |library| library.remove_source(&id, forget)).await
}

#[tauri::command]
pub async fn download_original(state: State<'_, AppState>, id: i64) -> Result<Vec<Asset>> {
    on_library(&state, move |library| library.download_original(id)).await
}

#[tauri::command]
pub async fn sync_source<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, AppState>,
    id: String,
    bring_back: bool,
) -> Result<ImportReport> {
    on_library(&state, move |library| {
        let options = ImportOptions { bring_back, ..Default::default() };
        library.sync_source(&id, options, emit_progress(app, IMPORT_PROGRESS))
    })
    .await
}

#[tauri::command]
pub async fn list_syncs(state: State<'_, AppState>, id: String) -> Result<Vec<Sync>> {
    on_library(&state, move |library| library.syncs(&id)).await
}
