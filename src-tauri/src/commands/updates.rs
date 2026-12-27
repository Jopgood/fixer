use crate::app_settings::AppSettings;
use crate::error::Result;
use crate::state::AppState;
use crate::updates::{Launch, Ready};
use serde::Serialize;
use tauri::async_runtime::spawn_blocking;
use tauri::{AppHandle, Emitter, Manager, Runtime, State};

const DOWNLOAD_PROGRESS: &str = "update-download";

#[derive(Serialize, Clone)]
struct Progress {
    version: String,
    done: u64,
    total: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    version: String,
    automatic: bool,
    /// None until this launch's first check.
    checked_at: Option<String>,
    ready: Option<Ready>,
}

#[tauri::command]
pub fn update_info<R: Runtime>(app: AppHandle<R>, state: State<AppState>) -> UpdateInfo {
    UpdateInfo {
        version: app.package_info().version.to_string(),
        automatic: AppSettings::load(state.app_dir()).update_automatically,
        checked_at: state.updates.checked_at(),
        ready: state.updates.ready(),
    }
}

#[tauri::command]
pub fn save_update_automatically(state: State<AppState>, automatic: bool) -> Result<()> {
    AppSettings::update(state.app_dir(), |settings| settings.update_automatically = automatic)
}

#[tauri::command]
pub async fn check_for_update<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, AppState>,
) -> Result<Option<Ready>> {
    let progress = |version: &str, done, total| {
        let _ = app.emit(DOWNLOAD_PROGRESS, Progress { version: version.into(), done, total });
    };
    state.updates.check(&app, progress).await
}

/// Never answers when it works: the app is gone by then.
#[tauri::command]
pub async fn restart_to_update<R: Runtime>(app: AppHandle<R>) -> Result<()> {
    spawn_blocking(move || {
        let state = app.state::<AppState>();
        let vault = state.library().ok().map(|library| library.vault().path.clone());
        state.updates.install(state.app_dir(), vault.as_deref())?;
        app.restart()
    })
    .await?
}

#[tauri::command]
pub fn take_launch(state: State<AppState>) -> Launch {
    state.updates.take_launch()
}
