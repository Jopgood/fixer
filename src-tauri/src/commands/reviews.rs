use super::on_library;
use crate::error::Result;
use crate::library::{NewReview, OpenReview};
use crate::state::AppState;
use tauri::State;

#[tauri::command]
pub async fn list_reviews(state: State<'_, AppState>) -> Result<Vec<OpenReview>> {
    on_library(&state, |library| library.open_reviews()).await
}

#[tauri::command]
pub async fn start_review(state: State<'_, AppState>, review: NewReview) -> Result<OpenReview> {
    on_library(&state, move |library| library.start_review(review)).await
}

#[tauri::command]
pub async fn set_review_finished(state: State<'_, AppState>, id: String, finished: bool) -> Result<()> {
    on_library(&state, move |library| library.set_review_finished(&id, finished)).await
}
