use super::on_library;
use crate::ai::{self, keychain};
use crate::error::Result;
use crate::library::{self, SuggestEstimate, SuggestReport};
use crate::state::AppState;
use serde::Serialize;
use std::sync::atomic::Ordering;
use tauri::{AppHandle, Emitter, Runtime, State};

const SUGGEST_PROGRESS: &str = "suggest-progress";

/// AI settings as the settings page shows them.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiInfo {
    #[serde(flatten)]
    settings: ai::Settings,
    /// Whether a key is saved; the key itself never goes to the page.
    has_key: bool,
    models: Vec<AiModel>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiModel {
    id: &'static str,
    label: &'static str,
    /// Rough cost of a 36-frame roll.
    per_roll: f64,
}

#[tauri::command]
pub async fn get_ai(state: State<'_, AppState>) -> Result<AiInfo> {
    let settings = state.library()?.ai_settings();
    let models = ai::MODELS
        .iter()
        .map(|m| AiModel { id: m.id, label: m.label, per_roll: ai::estimate(m.id, 36) })
        .collect();
    Ok(AiInfo { settings, has_key: keychain::key().is_some(), models })
}

#[tauri::command]
pub async fn save_ai(state: State<'_, AppState>, settings: ai::Settings) -> Result<()> {
    on_library(&state, move |library| library.save_ai_settings(&settings)).await
}

/// Save the API key in the Keychain; an empty key removes it.
#[tauri::command]
pub async fn set_api_key(key: String) -> Result<()> {
    keychain::set_key(&key)
}

#[tauri::command]
pub async fn suggest_estimate(
    state: State<'_, AppState>,
    ids: Vec<i64>,
    again: bool,
) -> Result<SuggestEstimate> {
    on_library(&state, move |library| library.suggest_estimate(&ids, again)).await
}

/// Ask Claude about the frames, sending `suggest-progress` as each one comes back.
#[tauri::command]
pub async fn suggest<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, AppState>,
    ids: Vec<i64>,
    again: bool,
) -> Result<SuggestReport> {
    library::suggest(state.library()?, ids, again, state.cancel_suggest.clone(), move |progress| {
        // Progress is only for show; a missed update changes nothing.
        let _ = app.emit(SUGGEST_PROGRESS, progress);
    })
    .await
}

/// Stop the run: frames not yet sent are skipped, those in flight finish.
#[tauri::command]
pub fn cancel_suggest(state: State<AppState>) {
    state.cancel_suggest.store(true, Ordering::Relaxed);
}
