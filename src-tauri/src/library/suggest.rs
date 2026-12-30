//! Asking Claude about a batch of frames. Each answer is written into the frame's
//! sidecar as waiting suggestions; a person accepts or rejects them later.

use super::Library;
use crate::ai::{self, keychain};
use crate::dates;
use crate::error::{Error, Result};
use crate::vault::collection::Collection;
use crate::vault::sidecar;
use crate::vault::suggestion::Suggestion;
use serde::Serialize;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use tauri::async_runtime::spawn_blocking;
use tokio::sync::Semaphore;

/// Frames sent at once.
const CONCURRENT: usize = 4;
/// The most-used tags sent as a vocabulary, when the person allows it.
const VOCABULARY_SIZE: usize = 200;
const AI_OFF: &str = "AI suggestions are off. Turn them on in Settings.";
const NO_KEY: &str = "No API key yet. Add one in Settings.";

/// What a run would cost, before the person confirms it.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SuggestEstimate {
    pub frames: usize,
    pub dollars: f64,
    pub model: &'static str,
    /// Why a run can't start yet, if it can't.
    pub blocked: Option<&'static str>,
}

/// Sent as each frame comes back, so suggestions appear while the run goes on.
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SuggestProgress {
    pub done: usize,
    pub total: usize,
    pub id: i64,
    /// The frame's waiting suggestions after this run.
    pub suggestions: Vec<Suggestion>,
    pub error: Option<String>,
}

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct SuggestReport {
    pub done: usize,
    pub failed: usize,
    /// The first error, as an example.
    pub error: Option<String>,
    pub cancelled: bool,
}

impl Library {
    pub fn suggest_estimate(&self, ids: &[i64], again: bool) -> Result<SuggestEstimate> {
        let settings = self.ai_settings();
        let frames = self.frames_to_suggest(ids, again)?.len();
        let blocked = if !settings.enabled {
            Some(AI_OFF)
        } else if !keychain::has_key(settings.provider) {
            Some(NO_KEY)
        } else {
            None
        };
        Ok(SuggestEstimate {
            frames,
            dollars: ai::estimate(&settings.model, frames),
            model: ai::model(&settings.model).label,
            blocked,
        })
    }

    /// The frames a run would send: those with no suggestions yet, or all with `again`.
    fn frames_to_suggest(&self, ids: &[i64], again: bool) -> Result<Vec<(i64, PathBuf)>> {
        let mut frames = Vec::new();
        for &id in ids {
            let photo = self.photo(id)?;
            if again || sidecar::read_or_new(&photo)?.suggestions.is_empty() {
                frames.push((id, photo));
            }
        }
        Ok(frames)
    }

    /// The vault's most-used tags, most used first, Recently Deleted aside.
    fn tag_vocabulary(&self) -> Result<Vec<String>> {
        let mut counts = HashMap::<String, usize>::new();
        let kept = self.assets()?.into_iter().filter(|asset| asset.deleted_at.is_none());
        for tag in kept.flat_map(|asset| asset.tags) {
            *counts.entry(tag).or_default() += 1;
        }
        let mut tags: Vec<_> = counts.into_iter().collect();
        tags.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
        Ok(tags.into_iter().take(VOCABULARY_SIZE).map(|(tag, _)| tag).collect())
    }

    /// What Claude is told about one frame, and the metadata-free copy it's shown.
    fn frame_context(
        &self,
        photo: &Path,
        collections: &[Collection],
        vocabulary: &[String],
    ) -> Result<(ai::Context, Vec<u8>)> {
        let frame = sidecar::read_or_new(photo)?;
        let context = ai::Context {
            stock: frame.stock.clone(),
            collections: collections
                .iter()
                .filter(|c| frame.collections.contains(&c.id))
                .map(|c| c.name.clone())
                .collect(),
            tags: frame.tags.clone(),
            avoid: frame.suggestions.iter().map(|s| s.value.clone()).collect(),
            vocabulary: vocabulary.to_vec(),
        };
        let copy = std::fs::read(self.cache.ai_copy(&self.image(photo, &frame.hash)?, &frame.hash)?)?;
        Ok((context, copy))
    }

    /// Add Claude's suggestions to a frame. The sidecar is read again here, as the person
    /// may have edited the frame while Claude was looking at it.
    fn add_suggestions(&self, photo: &Path, new: Vec<Suggestion>) -> Result<Vec<Suggestion>> {
        let sidecar = self.update_sidecar(photo, |sidecar| sidecar.suggestions.extend(new))?;
        Ok(sidecar.pending().cloned().collect())
    }
}

/// Everything a run needs, shared by the frames in flight.
struct SuggestRun {
    library: Arc<Library>,
    settings: ai::Settings,
    url: String,
    key: String,
    collections: Vec<Collection>,
    vocabulary: Vec<String>,
    client: reqwest::Client,
}

enum Outcome {
    Done,
    Failed(String),
    Cancelled,
}

/// Ask Claude about each frame in `ids`, a few at a time, calling `on_progress` as each
/// comes back. Setting `cancel` stops frames that haven't started; those in flight finish.
pub async fn suggest(
    library: Arc<Library>,
    ids: Vec<i64>,
    again: bool,
    cancel: Arc<AtomicBool>,
    on_progress: impl Fn(SuggestProgress) + Send + Sync + 'static,
) -> Result<SuggestReport> {
    let settings = library.ai_settings();
    if !settings.enabled {
        return Err(Error::Ai(AI_OFF.into()));
    }
    let url = settings.url()?;
    let key = keychain::key(settings.provider).ok_or_else(|| Error::Ai(NO_KEY.into()))?;
    let send_tags = settings.send_tags;
    let prepared = library.clone();
    let (frames, collections, vocabulary) = spawn_blocking(move || -> Result<_> {
        let vocabulary = if send_tags { prepared.tag_vocabulary()? } else { Vec::new() };
        Ok((prepared.frames_to_suggest(&ids, again)?, prepared.collections()?, vocabulary))
    })
    .await??;

    cancel.store(false, Ordering::Relaxed);
    let run =
        Arc::new(SuggestRun { library, settings, url, key, collections, vocabulary, client: ai::client()? });
    let slots = Arc::new(Semaphore::new(CONCURRENT));
    let done = Arc::new(AtomicUsize::new(0));
    let on_progress = Arc::new(on_progress);
    let total = frames.len();

    let tasks: Vec<_> = frames
        .into_iter()
        .map(|(id, photo)| {
            let (run, slots, done, cancel, on_progress) =
                (run.clone(), slots.clone(), done.clone(), cancel.clone(), on_progress.clone());
            tauri::async_runtime::spawn(async move {
                let Ok(_slot) = slots.acquire().await else { return Outcome::Cancelled };
                if cancel.load(Ordering::Relaxed) {
                    return Outcome::Cancelled;
                }
                let result = run.frame(photo).await;
                let done = done.fetch_add(1, Ordering::Relaxed) + 1;
                let (suggestions, error) = match result {
                    Ok(suggestions) => (suggestions, None),
                    Err(e) => (Vec::new(), Some(e.to_string())),
                };
                on_progress(SuggestProgress { done, total, id, suggestions, error: error.clone() });
                error.map_or(Outcome::Done, Outcome::Failed)
            })
        })
        .collect();

    let mut report = SuggestReport::default();
    for task in tasks {
        match task.await? {
            Outcome::Done => report.done += 1,
            Outcome::Failed(error) => {
                report.failed += 1;
                report.error.get_or_insert(error);
            }
            Outcome::Cancelled => report.cancelled = true,
        }
    }
    Ok(report)
}

impl SuggestRun {
    /// One frame: prepare it, ask Claude, keep the answer. Returns its waiting suggestions.
    async fn frame(self: Arc<Self>, photo: PathBuf) -> Result<Vec<Suggestion>> {
        let run = self.clone();
        let path = photo.clone();
        let (context, copy) =
            spawn_blocking(move || run.library.frame_context(&path, &run.collections, &run.vocabulary))
                .await??;

        let model = &self.settings.model;
        let request = ai::request(&self.settings.provider_model(), &copy, &context);
        let answer = ai::call(&self.client, &self.url, &self.key, &request).await?;
        let suggestions = ai::parse(&answer, model, &dates::timestamp(), &context)?;

        let library = self.library.clone();
        spawn_blocking(move || library.add_suggestions(&photo, suggestions)).await?
    }
}

#[cfg(test)]
mod tests {
    use crate::library::ImportOptions;
    use crate::library::test_support::*;
    use crate::vault::edit::Edit;

    #[test]
    fn estimates_only_frames_without_suggestions_and_says_why_it_cant_run() {
        let (tmp, library) = new_library();
        library
            .import(&copy_fixture("scans", &tmp.path().join("scans")), &ImportOptions::default(), |_, _| {})
            .unwrap();
        let ids: Vec<i64> = library.assets().unwrap().iter().map(|a| a.id).collect();
        let first = library.photo(ids[0]).unwrap();
        library.add_suggestions(&first, vec![Default::default()]).unwrap();

        let estimate = library.suggest_estimate(&ids, false).unwrap();
        assert_eq!(estimate.frames, 2);
        assert_eq!(estimate.blocked, Some(super::AI_OFF), "AI is off until turned on");
        assert_eq!(library.suggest_estimate(&ids, true).unwrap().frames, 3);
    }

    #[test]
    fn vocabulary_is_the_most_used_tags() {
        let (tmp, library) = new_library();
        library
            .import(&copy_fixture("scans", &tmp.path().join("scans")), &ImportOptions::default(), |_, _| {})
            .unwrap();
        let ids: Vec<i64> = library.assets().unwrap().iter().map(|a| a.id).collect();
        library.edit_assets(&ids, &Edit::AddTags(vec!["film".into()])).unwrap();
        library.edit_assets(&ids[..1], &Edit::AddTags(vec!["dusk".into()])).unwrap();
        assert_eq!(library.tag_vocabulary().unwrap(), ["film", "dusk"]);
        library.edit_assets(&ids[..1], &Edit::Deleted(true)).unwrap();
        assert_eq!(library.tag_vocabulary().unwrap(), ["film"]);
    }
}
