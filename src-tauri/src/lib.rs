//! Fixer's core. The layers, from the page down:
//!
//! - `commands`: what the page calls, one thin wrapper per command.
//! - `library`: an open vault with its index; every operation the app performs.
//! - `vault`: the files in the vault, which are the source of truth: XMP sidecars
//!   and the records in `.fixer/` (collections, saved views, kit, sidebar order).
//! - `index`: the per-Mac SQLite index and image cache, rebuildable from the vault.
//! - `media` and `ai`: reading photos through ImageIO, and asking Claude.
//! - `search`: smart search's model, run on this Mac.
//! - `updates`: fetching new versions of Fixer and swapping them in.

mod ai;
mod app_settings;
mod auto_sync;
mod commands;
mod content_hash;
mod dates;
mod error;
mod finder;
mod haptics;
mod http;
mod index;
mod library;
mod media;
mod menu;
mod recent_vaults;
mod search;
mod state;
mod tags;
mod trash;
mod updates;
mod vault;
mod watch;

use state::AppState;
use tauri::{Manager, RunEvent, Runtime};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let app_dir = app.path().data_dir()?.join("Fixer");
            let state = AppState::new(app_dir);
            state.updates.launched(state.app_dir(), &app.package_info().version.to_string());
            app.manage(state);
            Ok(())
        })
        .menu(menu::build)
        .on_menu_event(menu::on_event)
        .invoke_handler(handler())
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                let state = app.state::<AppState>();
                state.updates.install_on_quit(state.app_dir());
            }
        });
}

fn handler<R: Runtime>() -> impl Fn(tauri::ipc::Invoke<R>) -> bool + Send + Sync + 'static {
    tauri::generate_handler![
        commands::vault::recent_vaults,
        commands::vault::forget_recent_vault,
        commands::vault::reveal_in_finder,
        commands::vault::create_vault,
        commands::vault::open_vault,
        commands::library::list_assets,
        commands::library::import_folder,
        commands::library::stop_import,
        commands::library::rebuild_index,
        commands::library::sync_vault,
        commands::library::preview,
        commands::library::full_preview,
        commands::edits::edit_assets,
        commands::edits::undecide_photos,
        commands::edits::review_suggestions,
        commands::deleted::delete_for_good,
        commands::deleted::delete_original,
        commands::deleted::get_recently_deleted,
        commands::deleted::save_recently_deleted,
        commands::collections::list_collections,
        commands::collections::save_collection,
        commands::saved_views::list_saved_views,
        commands::saved_views::save_view,
        commands::saved_views::rename_saved_view,
        commands::saved_views::remove_saved_view,
        commands::reviews::list_reviews,
        commands::reviews::start_review,
        commands::reviews::set_review_finished,
        commands::kit::get_kit,
        commands::kit::save_kit,
        commands::sources::scan_folder,
        commands::sources::preview_source,
        commands::sources::get_copies,
        commands::sources::replace_copies,
        commands::sources::get_links,
        commands::sources::copy_links,
        commands::sources::set_source_linked,
        commands::sources::get_copied_from,
        commands::storage::get_storage,
        commands::storage::clear_pictures,
        commands::storage::clear_old_vaults,
        commands::storage::count_deletions,
        commands::storage::forget_deletions,
        commands::sources::stop_scan,
        commands::sources::folder_thumb,
        commands::sources::new_folder,
        commands::sources::list_sources,
        commands::sources::save_source,
        commands::sources::remove_source,
        commands::sources::download_original,
        commands::sources::sync_source,
        commands::sources::list_syncs,
        commands::sidebar::get_sidebar_order,
        commands::sidebar::save_sidebar_order,
        commands::sidebar::tap_trackpad,
        commands::ai::get_ai,
        commands::ai::save_ai,
        commands::ai::set_api_key,
        commands::ai::suggest_estimate,
        commands::ai::suggest,
        commands::ai::cancel_suggest,
        commands::search::smart_search_info,
        commands::search::install_smart_search,
        commands::search::remove_smart_search,
        commands::search::embed_photos,
        commands::search::smart_scores,
        commands::similar::similar_photos,
        commands::updates::update_info,
        commands::updates::save_update_automatically,
        commands::updates::check_for_update,
        commands::updates::restart_to_update,
        commands::updates::take_launch,
    ]
}
