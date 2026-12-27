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

const ROLL_KEYS: &[&str] = &[
    "id",
    "name",
    "folder",
    "stock",
    "format",
    "camera",
    "lens",
    "iso",
    "push",
    "shotFrom",
    "shotTo",
    "lab",
    "developed",
    "scanned",
    "notes",
];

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
    let report = page.ok("import_folder", json!({ "source": source }));
    assert_eq!(keys(&report), set(&["folder", "imported", "duplicates", "videos", "other", "failed"]));
    assert_eq!(report["imported"], 3);
    let folder = report["folder"].as_str().unwrap().to_owned();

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
            "capturedAt",
            "camera",
            "lens",
            "width",
            "height",
            "rollId",
            "frameNo",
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

    // Frames: the page spreads the frame, so `shotDate` arrives camelCase.
    let frame = json!({ "id": id, "shotDate": "2026-10-19", "camera": " Nikon FM2 ", "lens": "" });
    page.ok("update_frame", frame);
    let edited = page.ok("list_assets", json!({}));
    let edited = edited.as_array().unwrap().iter().find(|a| a["id"] == id).unwrap();
    assert_eq!((&edited["setShotDate"], &edited["setCamera"]), (&json!("2026-10-19"), &json!("Nikon FM2")));
    assert_eq!(edited["dateSource"], "frame");
    let bad =
        page.err("update_frame", json!({ "id": id, "shotDate": "19/10/2026", "camera": "", "lens": "" }));
    assert!(bad.contains("19/10/2026"), "{bad}");

    let reviewed =
        page.ok("review_suggestions", json!({ "ids": ids, "accept": true, "kind": null, "value": null }));
    assert_eq!(reviewed.as_array().unwrap().len(), ids.len());
    page.ok("review_suggestions", json!({ "ids": ids, "accept": false, "kind": "tag", "value": "Stage" }));

    let made = page.ok("make_roll", json!({ "folder": folder }));
    assert_eq!(keys(&made), set(ROLL_KEYS));
    let rolls = page.ok("list_rolls", json!({}));
    assert_eq!(rolls.as_array().unwrap().len(), 1);
    let mut roll_keys = set(ROLL_KEYS);
    roll_keys.insert("count");
    assert_eq!(keys(&rolls[0]), roll_keys);
    let mut roll = rolls[0].clone();
    roll.as_object_mut().unwrap().remove("count");
    roll["stock"] = json!("Portra 400");
    roll["shotFrom"] = json!("2026-10");
    page.ok("update_roll", json!({ "roll": roll }));
    let rolls = page.ok("list_rolls", json!({}));
    assert!(rolls.as_array().unwrap().iter().any(|r| r["stock"] == "Portra 400"));
    roll["shotFrom"] = json!("October");
    assert!(page.err("update_roll", json!({ "roll": roll })).contains("October"));

    let saved =
        page.ok("save_collection", json!({ "collection": { "id": "", "name": " Press ", "kind": "event" } }));
    assert_eq!(keys(&saved), set(&["id", "name", "kind", "from", "to"]));
    assert_eq!(saved["name"], "Press");
    assert_eq!(page.ok("list_collections", json!({})), json!([saved]));

    let kit = page.ok("get_kit", json!({}));
    assert_eq!(keys(&kit), set(&["stocks", "cameras", "lenses"]));
    assert_eq!(keys(&kit["stocks"][0]), set(&["maker", "name", "kind", "iso"]));
    let kit = json!({ "stocks": [], "cameras": [{ "maker": "Nikon", "model": "FM2" }], "lenses": [] });
    page.ok("save_kit", json!({ "kit": kit }));
    let camera = &page.ok("get_kit", json!({}))["cameras"][0];
    assert_eq!(keys(camera), set(&["maker", "model", "nickname"]));
    assert_eq!(camera["nickname"], "");

    let order = page.ok("get_sidebar_order", json!({}));
    assert_eq!(order, json!({ "views": [], "rolls": [], "collections": [] }));
    let order = json!({ "views": ["digital", "all"], "rolls": [], "collections": [saved["id"]] });
    page.ok("save_sidebar_order", json!({ "order": order }));
    assert_eq!(page.ok("get_sidebar_order", json!({})), order);
    // An empty section is how the page resets it.
    let reset = json!({ "views": [], "rolls": [], "collections": [saved["id"]] });
    page.ok("save_sidebar_order", json!({ "order": reset }));
    assert_eq!(page.ok("get_sidebar_order", json!({})), reset);
    page.ok("tap_trackpad", json!({}));

    // AI: off by default, and nothing is sent while it is.
    let ai = page.ok("get_ai", json!({}));
    assert_eq!(keys(&ai), set(&["enabled", "provider", "region", "model", "sendTags", "hasKey", "models"]));
    assert_eq!(ai["enabled"], false);
    assert_eq!(keys(&ai["models"][0]), set(&["id", "label", "perRoll"]));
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

    // Updates: on until turned off. Checking needs the updater plugin, which the mock app hasn't got.
    let updates = page.ok("update_info", json!({}));
    assert_eq!(keys(&updates), set(&["version", "automatic", "checkedAt", "ready"]));
    assert_eq!((&updates["automatic"], &updates["ready"]), (&json!(true), &Value::Null));
    page.ok("save_update_automatically", json!({ "automatic": false }));
    assert_eq!(page.ok("update_info", json!({}))["automatic"], false);
    assert!(page.err("restart_to_update", json!({})).contains("No update"));
    assert_eq!(page.ok("take_launch", json!({})), json!({ "updatedTo": null, "reopenVault": null }));

    // The index can be thrown away and rebuilt from the vault.
    assert_eq!(page.ok("rebuild_index", json!({})), 3);
    assert_eq!(page.ok("sync_vault", json!({})), json!({ "changed": 0, "merged": 0 }));
    let rebuilt = page.ok("list_assets", json!({}));
    let rebuilt =
        rebuilt.as_array().unwrap().iter().find(|a| a["originalFilename"] == edited["originalFilename"]);
    assert_eq!(rebuilt.unwrap()["rating"], 4);
}
