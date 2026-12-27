//! Fetching the model the first time smart search is turned on. The files land in a
//! folder beside the vaults' indexes, never in a vault.

use super::FILES;
use crate::error::{Error, Result};
use crate::http::STALLED;
use std::path::Path;
use tokio::io::AsyncWriteExt;

/// Pinned to a commit, so the files always match `FILES` and this code.
const SOURCE: &str =
    "https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/6b7c523703ae26e39be4b03774966f8571c7f523";

/// Download every model file missing from `dir`, reporting bytes done of the total.
pub async fn install(dir: &Path, progress: impl Fn(u64, u64)) -> Result<()> {
    tokio::fs::create_dir_all(dir).await?;
    let total = super::download_bytes();
    let mut done = 0;
    let failed = |e: reqwest::Error| Error::Search(format!("Couldn't download smart search: {e}"));
    let client =
        reqwest::Client::builder().connect_timeout(STALLED).read_timeout(STALLED).build().map_err(failed)?;
    for file in FILES {
        let out = dir.join(file.name);
        if out.exists() {
            done += file.bytes;
            continue;
        }
        let mut response = client
            .get(format!("{SOURCE}/{}", file.path))
            .send()
            .await
            .and_then(|r| r.error_for_status())
            .map_err(failed)?;
        // Written beside `out` and renamed, so a half-downloaded file never counts as there.
        let tmp = out.with_extension("part");
        let mut writer = tokio::fs::File::create(&tmp).await?;
        let mut written = 0;
        while let Some(chunk) = response.chunk().await.map_err(failed)? {
            writer.write_all(&chunk).await?;
            written += chunk.len() as u64;
            progress(done + written, total);
        }
        writer.flush().await?;
        if written != file.bytes {
            tokio::fs::remove_file(&tmp).await?;
            return Err(Error::Search("Smart search's download was cut short. Try again.".into()));
        }
        tokio::fs::rename(&tmp, &out).await?;
        done += written;
    }
    Ok(())
}
