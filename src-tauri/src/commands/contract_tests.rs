//! The contract with the page: every command called by name, with arguments shaped as
//! `src/lib/api/` sends them, through Tauri's own argument parsing and serialising.
//! A renamed field or argument breaks the app without breaking any other test.

use crate::state::AppState;
use serde_json::{Value, json};
use std::collections::BTreeSet;
use std::path::Path;
use tauri::test::{INVOKE_KEY, MockRuntime, get_ipc_response, mock_builder, mock_context, noop_assets};
use tauri::webview::InvokeRequest;
use tauri::{WebviewWindow, WebviewWindowBuilder};

struct Page {
    webview: WebviewWindow<MockRuntime>,
}

impl Page {
    fn open(app_dir: &Path) -> Page {
        let app = mock_builder()
            .manage(AppState::new(app_dir.to_path_buf()))
            .invoke_handler(crate::handler())
            .build(mock_context(noop_assets()))
            .unwrap();
        let webview = WebviewWindowBuilder::new(&app, "main", Default::default()).build().unwrap();
        Page { webview }
    }

    fn call(&self, cmd: &str, args: Value) -> Result<Value, Value> {
        get_ipc_response(
            &self.webview,
            InvokeRequest {
                cmd: cmd.into(),
                callback: tauri::ipc::CallbackFn(0),
                error: tauri::ipc::CallbackFn(1),
                url: "tauri://localhost".parse().unwrap(),
                body: args.into(),
                headers: Default::default(),
                invoke_key: INVOKE_KEY.to_string(),
            },
        )
        .map(|body| body.deserialize::<Value>().unwrap())
    }

    fn ok(&self, cmd: &str, args: Value) -> Value {
        self.call(cmd, args).unwrap_or_else(|e| panic!("{cmd} failed: {e}"))
    }

    fn err(&self, cmd: &str, args: Value) -> String {
        match self.call(cmd, args) {
            Ok(v) => panic!("{cmd} should have failed, returned {v}"),
            // Errors reach the page as plain strings, shown as they are in a toast.
            Err(Value::String(message)) => message,
            Err(other) => panic!("{cmd} failed with a non-string error: {other}"),
        }
    }
}

fn keys(value: &Value) -> BTreeSet<&str> {
    value.as_object().unwrap_or_else(|| panic!("not an object: {value}")).keys().map(String::as_str).collect()
}

fn set<'a>(names: &[&'a str]) -> BTreeSet<&'a str> {
    names.iter().copied().collect()
}

#[test]
fn every_command_answers_the_page() {
    let tmp = tempfile::tempdir().unwrap();
    let page = Page::open(&tmp.path().join("app"));

    // Before a vault is open.
    assert_eq!(page.err("list_assets", json!({})), "No vault is open.");
    assert_eq!(page.ok("recent_vaults", json!({})), json!([]));

    let vault_path = tmp.path().join("Fixer Vault");
    let vault = page.ok("create_vault", json!({ "path": vault_path }));
    assert_eq!(keys(&vault), set(&["path", "name", "id"]));
    assert_eq!(page.ok("recent_vaults", json!({})), json!([vault_path]));
    assert_eq!(page.ok("forget_recent_vault", json!({ "path": vault_path })), json!([]));
    assert_eq!(page.ok("open_vault", json!({ "path": vault_path }))["id"], vault["id"]);

    let source = crate::library::test_support::copy_fixture("source", &tmp.path().join("Press night"));
    let report = page.ok("import_folder", json!({ "source": source, "options": {} }));
    assert_eq!(
        keys(&report),
        set(&[
            "imported",
            "duplicates",
            "deleted",
            "restored",
            "undated",
            "videos",
            "other",
            "failed",
            "stopped",
            "review"
        ])
    );
    assert_eq!(report["imported"], 3);

    let assets = page.ok("list_assets", json!({}));
    let asset = &assets[0];
    assert_eq!(
        keys(asset),
        set(&[
            "id",
            "path",
            "originalFilename",
            "thumb",
            "favorite",
            "importedAt",
            "deletedAt",
            "review",
            "reviewedAt",
            "capturedAt",
            "camera",
            "lens",
            "width",
            "height",
            "stock",
            "shotDate",
            "dateSource",
            "setShotDate",
            "setCamera",
            "setLens",
            "rating",
            "title",
            "tags",
            "collections",
            "caption",
            "suggestions",
            "link",
        ])
    );
    let id = asset["id"].as_i64().unwrap();
    let ids: Vec<i64> = assets.as_array().unwrap().iter().map(|a| a["id"].as_i64().unwrap()).collect();

    // Copies for the loupe come back as a path the page loads; off a Mac there's no ImageIO.
    for cmd in ["preview", "full_preview"] {
        #[cfg(target_os = "macos")]
        assert!(page.ok(cmd, json!({ "id": id })).as_str().unwrap().ends_with(".jpg"));
        #[cfg(not(target_os = "macos"))]
        assert_eq!(page.err(cmd, json!({ "id": id })), "Fixer can't do that on this computer.");
    }

    // Edits, as `Edit` in assets.ts: `{ kind, value }` with camelCase kinds. Each returns the
    // photos as they now are, which the page puts straight into its cache.
    let mut edited = Value::Null;
    for edit in [
        json!({ "kind": "rating", "value": 4 }),
        json!({ "kind": "favorite", "value": true }),
        json!({ "kind": "title", "value": "Curtain call" }),
        json!({ "kind": "addTags", "value": ["Stage", "Places|Leeds"] }),
        json!({ "kind": "place", "value": "York" }),
        json!({ "kind": "addToCollection", "value": "c1" }),
    ] {
        edited = page.ok("edit_assets", json!({ "ids": [id], "edit": edit }))[0].take();
    }
    assert_eq!(keys(&edited), keys(asset));
    assert_eq!(
        (&edited["rating"], &edited["favorite"], &edited["title"]),
        (&json!(4), &json!(true), &json!("Curtain call"))
    );
    assert_eq!(edited["tags"], json!(["Stage", "Places|York"]));
    assert_eq!(edited["collections"], json!(["c1"]));
    let listed = page.ok("list_assets", json!({}));
    assert_eq!(listed.as_array().unwrap().iter().find(|a| a["id"] == id), Some(&edited));

    let edit = |kind: &str, value: &str| json!({ "ids": [id], "edit": { "kind": kind, "value": value } });
    page.ok("edit_assets", edit("shotDate", "2026-10-19"));
    page.ok("edit_assets", edit("lens", "50mm"));
    page.ok("edit_assets", edit("stock", "Portra 400"));
    let edited = &page.ok("edit_assets", edit("camera", " Nikon FM2 "))[0];
    assert_eq!((&edited["setShotDate"], &edited["setCamera"]), (&json!("2026-10-19"), &json!("Nikon FM2")));
    assert_eq!((&edited["setLens"], &edited["stock"]), (&json!("50mm"), &json!("Portra 400")));
    assert_eq!(edited["dateSource"], "set");
    let bad = page.err("edit_assets", edit("shotDate", "19/10/2026"));
    assert!(bad.contains("19/10/2026"), "{bad}");

    let reviewed =
        page.ok("review_suggestions", json!({ "ids": ids, "accept": true, "kind": null, "value": null }));
    assert_eq!(reviewed.as_array().unwrap().len(), ids.len());
    page.ok("review_suggestions", json!({ "ids": ids, "accept": false, "kind": "tag", "value": "Stage" }));

    let saved =
        page.ok("save_collection", json!({ "collection": { "id": "", "name": " Press ", "kind": "event" } }));
    assert_eq!(keys(&saved), set(&["id", "name", "kind", "from", "to"]));
    assert_eq!(saved["name"], "Press");
    assert_eq!(page.ok("list_collections", json!({})), json!([saved]));

    let filter = json!([
        { "property": "collection", "values": [""] },
        { "property": "tag", "values": ["dusk"], "not": true },
    ]);
    let view = json!({ "id": "", "name": " To sort ", "quick": null, "filter": filter, "search": "" });
    let view = page.ok("save_view", json!({ "view": view }));
    assert_eq!(keys(&view), set(&["id", "name", "quick", "filter", "search"]));
    assert_eq!(view["name"], "To sort");
    assert_eq!(view["filter"], filter);
    assert_eq!(page.ok("list_saved_views", json!({})), json!([view]));
    let view = page.ok("rename_saved_view", json!({ "id": view["id"], "name": "Unsorted" }));
    assert_eq!((&view["name"], &view["filter"]), (&json!("Unsorted"), &filter));
    assert_eq!(page.ok("remove_saved_view", json!({ "id": view["id"] })), view);
    assert_eq!(page.ok("list_saved_views", json!({})), json!([]));

    let new = json!({ "name": "Press", "startedFrom": "Collections", "backTo": "/photos", "ids": ids });
    let review = page.ok("start_review", json!({ "review": new }));
    assert_eq!(keys(&review), set(&["id", "name", "startedAt", "startedFrom", "backTo", "ids"]));
    assert_eq!(review["ids"].as_array().unwrap().len(), ids.len());
    assert_eq!(page.ok("list_reviews", json!({})), json!([review]));
    page.ok("set_review_finished", json!({ "id": review["id"], "finished": true }));
    assert_eq!(page.ok("list_reviews", json!({})), json!([]));

    let kit = page.ok("get_kit", json!({}));
    assert_eq!(keys(&kit), set(&["stocks", "cameras", "lenses"]));
    assert_eq!(keys(&kit["stocks"][0]), set(&["maker", "name", "kind", "iso"]));
    let kit = json!({ "stocks": [], "cameras": [{ "maker": "Nikon", "model": "FM2" }], "lenses": [] });
    page.ok("save_kit", json!({ "kit": kit }));
    let camera = &page.ok("get_kit", json!({}))["cameras"][0];
    assert_eq!(keys(camera), set(&["maker", "model", "nickname"]));
    assert_eq!(camera["nickname"], "");

    let clearing = page.ok("get_recently_deleted", json!({}));
    assert_eq!(clearing, json!({ "clearAfterDays": null }));
    let clearing = json!({ "clearAfterDays": 30 });
    page.ok("save_recently_deleted", json!({ "settings": clearing }));
    assert_eq!(page.ok("get_recently_deleted", json!({})), clearing);

    // Sources: a folder is looked through, kept, synced and forgotten again.
    let card = crate::library::test_support::copy_fixture("scans", &tmp.path().join("Card"));
    page.ok("stop_scan", json!({}));
    page.ok("stop_import", json!({}));
    let scan = page.ok("scan_folder", json!({ "path": card }));
    assert_eq!(
        page.ok("new_folder", json!({ "path": card })),
        json!({ "wasLinked": false, "memoryCard": false })
    );
    assert_eq!(
        keys(&scan),
        set(&["path", "name", "photos", "videos", "lastImport", "wasLinked", "memoryCard"])
    );
    assert_eq!(keys(&scan["photos"][0]), set(&["path", "takenAt", "status", "size", "onlineOnly"]));
    assert_eq!(scan["photos"][0]["status"], "new");
    let thumb = json!({ "path": card.join("01.jpg") });
    #[cfg(target_os = "macos")]
    assert!(page.ok("folder_thumb", thumb).as_str().unwrap().ends_with(".jpg"));
    #[cfg(not(target_os = "macos"))]
    page.err("folder_thumb", thumb);
    let left_out = json!([{ "path": "01.jpg", "takenAt": scan["photos"][0]["takenAt"] }]);
    let source = json!({ "id": "", "name": "Card", "path": scan["path"], "leftOut": left_out });
    let source = page.ok("save_source", json!({ "source": source }));
    assert_eq!(
        keys(&source),
        set(&[
            "id",
            "name",
            "path",
            "from",
            "to",
            "automatic",
            "review",
            "leftOut",
            "linked",
            "disconnected",
            "connected",
            "syncing",
            "memoryCard"
        ])
    );
    assert_eq!(page.ok("list_sources", json!({})), json!([source]));
    let preview = page.ok("preview_source", json!({ "id": source["id"], "count": 1 }));
    assert_eq!((preview["photos"].as_array().unwrap().len(), &preview["more"]), (1, &json!(true)));
    let report = page.ok("sync_source", json!({ "id": source["id"], "bringBack": false }));
    assert_eq!(report["imported"], 2);
    let syncs = page.ok("list_syncs", json!({ "id": source["id"] }));
    assert_eq!((syncs[0]["imported"].clone(), &syncs[0]["sourceId"]), (json!(2), &source["id"]));
    assert!(syncs[0]["importedAt"].is_string());
    let options =
        json!({ "sourceId": source["id"], "photos": ["01.jpg"], "bringBackPhotos": [], "review": true });
    let report = page.ok("import_folder", json!({ "source": card, "options": options }));
    assert_eq!(report["imported"], 1);
    page.ok("remove_source", json!({ "id": source["id"], "forget": false }));
    assert_eq!(page.ok("list_sources", json!({})), json!([]));

    // Linked instead, its photos stay in the folder.
    let own = card.join("only-here.jpg");
    std::fs::write(&own, [std::fs::read(card.join("01.jpg")).unwrap(), b"another".to_vec()].concat())
        .unwrap();
    let linked = json!({ "id": "", "name": "Card", "path": scan["path"], "linked": true });
    let linked = page.ok("save_source", json!({ "source": linked }));
    let report = page.ok("sync_source", json!({ "id": linked["id"], "bringBack": false }));
    assert_eq!((&report["imported"], &report["duplicates"]), (&json!(1), &json!(3)));
    // Only files whose EXIF could be read are remembered, which needs ImageIO.
    let copies = if cfg!(target_os = "macos") { 3 } else { 0 };
    let waiting = page.ok("get_copies", json!({ "id": linked["id"] }));
    assert_eq!(keys(&waiting), set(&["count", "replaceable", "size"]));
    assert_eq!((&waiting["count"], &waiting["replaceable"]), (&json!(copies), &json!(copies)));
    let photos = page.ok("list_assets", json!({}));
    let photo = photos.as_array().unwrap().iter().find(|photo| !photo["link"].is_null()).unwrap().clone();
    assert_eq!(keys(&photo["link"]), set(&["source", "path", "original", "size"]));
    assert_eq!(
        (&photo["link"]["path"], &photo["link"]["original"]),
        (&json!("only-here.jpg"), &json!("here"))
    );
    assert_eq!(page.ok("download_original", json!({ "id": photo["id"] }))[0]["id"], photo["id"]);
    let which = json!({ "source": linked["id"] });
    let links = page.ok("get_links", json!({ "photos": which }));
    assert_eq!(keys(&links), set(&["count", "size", "onlineOnly", "downloadSize", "unavailable", "free"]));
    assert_eq!(links["count"], 1);
    let switched = page.ok("set_source_linked", json!({ "id": linked["id"], "linked": false }));
    assert_eq!(switched["linked"], false);
    let report = page.ok("copy_links", json!({ "photos": { "photos": [photo["id"]] } }));
    assert_eq!(report, json!({ "copied": 1, "unavailable": 0, "failed": [], "stopped": false }));
    let from = page.ok("get_copied_from", json!({ "id": photo["id"] }));
    assert_eq!(
        from,
        json!({ "path": own.canonicalize().unwrap(), "isFile": true, "sourceId": linked["id"] })
    );
    assert_eq!(page.ok("count_deletions", json!({ "sourceId": linked["id"] })), 0);
    let storage = page.ok("get_storage", json!({}));
    assert_eq!(keys(&storage), set(&["pictures", "kept", "oldVaults", "disconnected", "deletions"]));
    for command in ["clear_pictures", "clear_old_vaults", "forget_deletions"] {
        page.ok(command, json!({}));
    }
    let report = page.ok("delete_original", json!({ "id": photo["id"] }));
    assert_eq!(report, json!({ "deleted": 0, "failed": [] }));
    page.ok("remove_source", json!({ "id": linked["id"], "forget": true }));
    assert!(own.exists());

    let order = page.ok("get_sidebar_order", json!({}));
    assert_eq!(order, json!({ "views": [], "savedViews": [], "collections": [] }));
    let order = json!({ "views": ["film", "all"], "savedViews": [], "collections": [saved["id"]] });
    page.ok("save_sidebar_order", json!({ "order": order }));
    assert_eq!(page.ok("get_sidebar_order", json!({})), order);
    // An empty section is how the page resets it.
    let reset = json!({ "views": [], "savedViews": [], "collections": [saved["id"]] });
    page.ok("save_sidebar_order", json!({ "order": reset }));
    assert_eq!(page.ok("get_sidebar_order", json!({})), reset);
    page.ok("tap_trackpad", json!({}));

    // AI: off by default, and nothing is sent while it is.
    let ai = page.ok("get_ai", json!({}));
    assert_eq!(keys(&ai), set(&["enabled", "provider", "region", "model", "sendTags", "hasKey", "models"]));
    assert_eq!(ai["enabled"], false);
    assert_eq!(keys(&ai["models"][0]), set(&["id", "label", "perHundred"]));
    let estimate = page.ok("suggest_estimate", json!({ "ids": ids, "again": false }));
    assert_eq!(keys(&estimate), set(&["frames", "dollars", "model", "blocked"]));
    assert!(estimate["blocked"].is_string());
    let settings = json!({
        "enabled": true, "provider": "bedrock", "region": "eu-west-1", "model": ai["model"], "sendTags": false
    });
    page.ok("save_ai", json!({ "settings": settings }));
    let saved = page.ok("get_ai", json!({}));
    assert_eq!((&saved["enabled"], &saved["provider"]), (&json!(true), &json!("bedrock")));
    page.ok("cancel_suggest", json!({}));

    // Smart search: off until its model is downloaded, and nothing is found while it is.
    let smart = page.ok("smart_search_info", json!({}));
    assert_eq!(keys(&smart), set(&["installed", "downloadBytes"]));
    assert_eq!(smart["installed"], false);
    assert!(page.err("smart_scores", json!({ "text": "red door" })).contains("Smart search"));
    assert!(page.err("embed_photos", json!({})).contains("Smart search"));
    page.ok("remove_smart_search", json!({}));

    let similar = page.ok("similar_photos", json!({ "ids": ids }));
    assert_eq!(keys(&similar), set(&["groups", "sharpness"]));
    assert_eq!(similar["groups"].as_array().unwrap().len(), 3);

    // Updates: on until turned off. Checking needs the updater plugin, which the mock app hasn't got.
    let updates = page.ok("update_info", json!({}));
    assert_eq!(keys(&updates), set(&["version", "automatic", "checkedAt", "ready"]));
    assert_eq!((&updates["automatic"], &updates["ready"]), (&json!(true), &Value::Null));
    page.ok("save_update_automatically", json!({ "automatic": false }));
    assert_eq!(page.ok("update_info", json!({}))["automatic"], false);
    assert!(page.err("restart_to_update", json!({})).contains("No update"));
    assert_eq!(page.ok("take_launch", json!({})), json!({ "updatedTo": null, "reopenVault": null }));

    // The index can be thrown away and rebuilt from the vault.
    assert_eq!(page.ok("rebuild_index", json!({})), 7);
    assert_eq!(page.ok("sync_vault", json!({})), json!({ "changed": 0, "merged": 0 }));
    let rebuilt = page.ok("list_assets", json!({}));
    let rebuilt =
        rebuilt.as_array().unwrap().iter().find(|a| a["originalFilename"] == edited["originalFilename"]);
    assert_eq!(rebuilt.unwrap()["rating"], 4);

    // Only what's in Recently Deleted can be deleted for good.
    let report = page.ok("delete_for_good", json!({ "ids": ids }));
    assert_eq!(report, json!({ "deleted": 0, "failed": [] }));
    let edit = json!({ "kind": "review", "value": "skipped" });
    assert_eq!(page.ok("edit_assets", json!({ "ids": [id], "edit": edit }))[0]["review"], "skipped");
    let before = json!([{ "id": id, "review": null, "reviewedAt": null }]);
    assert_eq!(page.ok("undecide_photos", json!({ "photos": before }))[0]["review"], Value::Null);
    let edit = json!({ "kind": "deleted", "value": true });
    let removed = &page.ok("edit_assets", json!({ "ids": [id], "edit": edit }))[0];
    assert!(removed["deletedAt"].is_string());
    assert_eq!(page.ok("delete_for_good", json!({ "ids": [id] }))["deleted"], 1);
    assert_eq!(page.ok("list_assets", json!({})).as_array().unwrap().len(), 6);

    let linked = json!({ "id": "", "name": "Card", "path": scan["path"], "linked": true });
    let linked = page.ok("save_source", json!({ "source": linked }));
    page.ok("sync_source", json!({ "id": linked["id"], "bringBack": false }));
    let copies = page.ok("get_copies", json!({ "id": linked["id"] }))["count"].clone();
    assert_eq!(copies != 0, cfg!(target_os = "macos"));
    let replaced = page.ok("replace_copies", json!({ "id": linked["id"] }));
    assert_eq!(replaced, json!({ "replaced": copies, "kept": 0, "failed": [], "stopped": false }));
}
