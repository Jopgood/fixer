//! Smart search over the library: each photo's thumbnail becomes a vector once, and a
//! search compares the words' vector with every photo's.

use super::Library;
use crate::error::Result;
use crate::search::Clip;

impl Library {
    /// Give smart search every photo it hasn't seen. Returns how many it tried.
    pub fn embed_photos(&self, clip: &Clip, progress: impl Fn(usize, usize)) -> Result<usize> {
        let todo = self.index.unembedded()?;
        for (done, (_, path, hash)) in todo.iter().enumerate() {
            if let Ok(image) = self.image(&self.vault.path.join(path), hash) {
                self.cache.ensure_thumb(&image, hash);
            }
            // A photo that fails is tried again on the next run; remember failures if that gets slow.
            match self.cache.thumb(hash).map(|thumb| clip.embed_image(&thumb)) {
                Some(Ok(vector)) => self.index.set_embedding(hash, &vector)?,
                Some(Err(e)) => eprintln!("smart search for {path}: {e}"),
                None => {}
            }
            progress(done + 1, todo.len());
        }
        Ok(todo.len())
    }

    /// How well each photo smart search has seen matches `text`, by photo id.
    pub fn smart_scores(&self, clip: &Clip, text: &str) -> Result<Vec<(i64, f32)>> {
        let query = clip.embed_text(text)?;
        let score = |vector: &[f32]| vector.iter().zip(&query).map(|(a, b)| a * b).sum();
        Ok(self.index.embeddings()?.into_iter().map(|(id, vector)| (id, score(&vector))).collect())
    }
}
