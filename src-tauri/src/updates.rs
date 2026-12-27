//! Updating Fixer from its GitHub releases. A new version is downloaded while the app
//! runs, but only swapped in as it closes: macOS ties the running app's access to the
//! Keychain and to folders to the copy on disk.

use crate::app_settings::AppSettings;
use crate::error::{Error, Result};
use crate::http::STALLED;
use serde::Serialize;
use std::path::Path;
use std::sync::{Mutex, MutexGuard, PoisonError};
use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_updater::{Error as UpdaterError, Update, UpdaterExt};

#[derive(Default)]
pub struct Updates {
    downloaded: Mutex<Option<Downloaded>>,
    /// Held through a check, so a second one waits for the first one's answer.
    checking: tokio::sync::Mutex<()>,
    checked_at: Mutex<Option<String>>,
    launch: Mutex<Launch>,
}

struct Downloaded {
    update: Update,
    bytes: Vec<u8>,
}

/// A downloaded version, waiting for Fixer to close.
#[derive(Serialize, Debug, PartialEq)]
pub struct Ready {
    version: String,
    notes: String,
}

/// What an update left for the first page to do.
#[derive(Serialize, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Launch {
    updated_to: Option<String>,
    reopen_vault: Option<String>,
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

impl Updates {
    pub fn launched(&self, app_dir: &Path, version: &str) {
        let launch = AppSettings::update(app_dir, |settings| {
            let last = settings.last_version.replace(version.into());
            Launch {
                updated_to: last.filter(|last| last != version).map(|_| version.into()),
                reopen_vault: settings.reopen_vault.take(),
            }
        });
        // Failing to save must not stop the app from opening.
        *lock(&self.launch) = launch.unwrap_or_default();
    }

    /// Answers once, so reloading the page doesn't greet the person again.
    pub fn take_launch(&self) -> Launch {
        std::mem::take(&mut lock(&self.launch))
    }

    pub fn checked_at(&self) -> Option<String> {
        lock(&self.checked_at).clone()
    }

    pub fn ready(&self) -> Option<Ready> {
        lock(&self.downloaded).as_ref().map(|Downloaded { update, .. }| Ready {
            version: update.version.clone(),
            notes: update.body.clone().unwrap_or_default(),
        })
    }

    /// Look for a newer version and download it, reporting its version and bytes done of the total.
    pub async fn check<R: Runtime>(
        &self,
        app: &AppHandle<R>,
        progress: impl Fn(&str, u64, u64),
    ) -> Result<Option<Ready>> {
        let _checking = self.checking.lock().await;
        if let Some(ready) = self.ready() {
            return Ok(Some(ready));
        }
        if !is_bundled(&tauri::process::current_binary(&app.env())?) {
            return Err(Error::Update("Only the installed app can update itself.".into()));
        }
        let updater = app
            .updater_builder()
            .configure_client(|client| client.connect_timeout(STALLED).read_timeout(STALLED))
            .build()
            .map_err(check_failed)?;
        let found = updater.check().await.map_err(check_failed)?;
        if let Some(update) = found {
            let mut done = 0;
            let bytes = update
                .download(
                    |chunk, total| {
                        done += chunk as u64;
                        progress(&update.version, done, total.unwrap_or(0));
                    },
                    || {},
                )
                .await
                .map_err(download_failed)?;
            *lock(&self.downloaded) = Some(Downloaded { update, bytes });
        }
        *lock(&self.checked_at) = Some(chrono::Utc::now().to_rfc3339());
        Ok(self.ready())
    }

    /// Swap in the downloaded version. `vault` opens again when Fixer comes back.
    pub fn install(&self, app_dir: &Path, vault: Option<&Path>) -> Result<()> {
        // Installing can wait on the main thread to ask for an admin password, and the main
        // thread takes this lock too, so it must be free by then.
        let taken = lock(&self.downloaded).take();
        let Some(downloaded) = taken else {
            return Err(Error::Update("No update is ready to install.".into()));
        };
        if let Err(e) = downloaded.update.install(&downloaded.bytes) {
            *lock(&self.downloaded) = Some(downloaded);
            return Err(Error::Update(format!(
                "Couldn't install the update. Check that Fixer is in your Applications folder. ({e})"
            )));
        }
        let reopen = vault.map(|path| path.to_string_lossy().into_owned());
        // The new version is in place; without this it opens on the welcome screen.
        let _ = AppSettings::update(app_dir, |settings| settings.reopen_vault = reopen);
        Ok(())
    }

    /// With automatic updates off, only Restart now installs.
    pub fn install_on_quit(&self, app_dir: &Path) {
        if !AppSettings::load(app_dir).update_automatically {
            return;
        }
        let taken = lock(&self.downloaded).take();
        if let Some(Downloaded { update, bytes }) = taken
            && let Err(e) = update.install(bytes)
        {
            eprintln!("Couldn't install the update: {e}");
        }
    }
}

/// The updater replaces the folder a loose binary sits in, such as `target/debug`.
fn is_bundled(binary: &Path) -> bool {
    binary.ancestors().any(|dir| dir.extension().is_some_and(|ext| ext == "app"))
}

fn unreachable(error: &UpdaterError) -> bool {
    match error {
        UpdaterError::Reqwest(e) => !e.is_decode(),
        UpdaterError::Network(_) => true,
        _ => false,
    }
}

fn check_failed(error: UpdaterError) -> Error {
    Error::Update(match error {
        // Any answer but a success, such as a release published moments ago without its update file.
        UpdaterError::ReleaseNotFound => {
            "Couldn't check for updates. GitHub has no update to offer yet. Try again later.".into()
        }
        e if unreachable(&e) => "Couldn't check for updates. Fixer can't reach GitHub.".into(),
        e => format!("Couldn't check for updates. ({e})"),
    })
}

fn download_failed(error: UpdaterError) -> Error {
    Error::Update(if unreachable(&error) {
        "Couldn't download the update. Fixer lost its connection to GitHub.".into()
    } else {
        format!("Couldn't download the update. ({error})")
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn greets_once_after_an_update_and_not_on_a_first_launch() {
        let tmp = tempfile::tempdir().unwrap();
        let launch = |version: &str| {
            let updates = Updates::default();
            updates.launched(tmp.path(), version);
            let launch = updates.take_launch();
            assert_eq!(updates.take_launch(), Launch::default());
            launch
        };
        assert_eq!(launch("0.2.0"), Launch::default());
        assert_eq!(launch("0.2.0"), Launch::default());
        AppSettings::update(tmp.path(), |s| s.reopen_vault = Some("/Vault".into())).unwrap();
        let updated = Launch { updated_to: Some("0.3.0".into()), reopen_vault: Some("/Vault".into()) };
        assert_eq!(launch("0.3.0"), updated);
        assert_eq!(launch("0.3.0"), Launch::default());
    }

    #[test]
    fn only_an_app_bundle_is_replaced() {
        assert!(is_bundled(Path::new("/Applications/Fixer.app/Contents/MacOS/fixer")));
        assert!(!is_bundled(Path::new("/code/fixer/target/debug/fixer")));
    }
}
