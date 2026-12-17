//! The app menu. The stock Edit menu's Select All swallows ⌘A before the page sees it,
//! so Fixer's sends an event instead: the page selects the text in a field, or every
//! photo in view.

use tauri::menu::{Menu, MenuEvent, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Emitter, Runtime};

const SELECT_ALL: &str = "select-all";

pub fn build<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let select_all = MenuItem::with_id(app, SELECT_ALL, "Select All", true, Some("CmdOrCtrl+A"))?;
    let edit = Submenu::with_items(
        app,
        "Edit",
        true,
        &[
            &PredefinedMenuItem::undo(app, None)?,
            &PredefinedMenuItem::redo(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::cut(app, None)?,
            &PredefinedMenuItem::copy(app, None)?,
            &PredefinedMenuItem::paste(app, None)?,
            &select_all,
        ],
    )?;
    let menu = Menu::default(app)?;
    let is_edit = |item: &tauri::menu::MenuItemKind<R>| {
        item.as_submenu().is_some_and(|submenu| submenu.text().is_ok_and(|text| text == "Edit"))
    };
    if let Some(stock_edit) = menu.items()?.into_iter().find(is_edit) {
        menu.remove(&stock_edit)?;
    }
    menu.insert(&edit, 1)?;
    Ok(menu)
}

pub fn on_event<R: Runtime>(app: &AppHandle<R>, event: MenuEvent) {
    if event.id() == SELECT_ALL {
        // Nothing to do if the window has gone.
        let _ = app.emit(SELECT_ALL, ());
    }
}
