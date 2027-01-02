//! The commands the page calls. Each is a thin wrapper: it takes the page's arguments,
//! runs a `Library` method off the async runtime, and returns its result. Names,
//! arguments and result shapes are the contract with `src/lib/api/` in the front end.

pub mod ai;
pub mod collections;
pub mod deleted;
pub mod edits;
pub mod kit;
pub mod library;
pub mod reviews;
pub mod saved_views;
pub mod search;
pub mod sidebar;
pub mod similar;
pub mod sources;
pub mod storage;
pub mod updates;
pub mod vault;

#[cfg(test)]
mod contract_tests;

use crate::error::Result;
use crate::library::Library;
use crate::state::AppState;
use tauri::async_runtime::spawn_blocking;

/// Run `work` on the open library on a blocking thread: it reads and writes files and
/// SQLite, which would otherwise stall the async runtime.
async fn on_library<T: Send + 'static>(
    state: &AppState,
    work: impl FnOnce(&Library) -> Result<T> + Send + 'static,
) -> Result<T> {
    let library = state.library()?;
    spawn_blocking(move || work(&library)).await?
}
