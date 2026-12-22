use super::on_library;
use crate::error::Result;
use crate::state::AppState;
use crate::vault::sidebar::SidebarOrder;
use tauri::State;

#[tauri::command]
pub async fn get_sidebar_order(state: State<'_, AppState>) -> Result<SidebarOrder> {
    on_library(&state, |library| Ok(library.sidebar_order())).await
}

#[tauri::command]
pub async fn save_sidebar_order(state: State<'_, AppState>, order: SidebarOrder) -> Result<()> {
    on_library(&state, move |library| library.save_sidebar_order(&order)).await
}

/// Not async, because Tauri runs those on the main thread, where AppKit needs to be.
#[tauri::command]
pub fn tap_trackpad() {
    crate::haptics::tap();
}
