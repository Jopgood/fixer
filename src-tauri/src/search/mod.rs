//! Smart search: OpenAI's CLIP (ViT-B/32) run on this Mac through ONNX Runtime. It turns
//! a photo and a phrase into vectors that point the same way when they match.

mod clip;
mod download;

pub use clip::Clip;
pub use download::install;

use crate::error::Result;
use std::path::{Path, PathBuf};

struct ModelFile {
    /// Where it is in the model's repository.
    path: &'static str,
    /// What it's called on this Mac.
    name: &'static str,
    bytes: u64,
}

const FILES: [ModelFile; 3] = [
    ModelFile { path: "onnx/vision_model_quantized.onnx", name: "vision.onnx", bytes: 89_117_001 },
    ModelFile { path: "onnx/text_model_quantized.onnx", name: "text.onnx", bytes: 64_504_507 },
    ModelFile { path: "tokenizer.json", name: "tokenizer.json", bytes: 2_224_119 },
];

/// `~/Library/Application Support/Fixer/models/clip-vit-b32`, shared by every vault.
pub fn model_dir(app_dir: &Path) -> PathBuf {
    app_dir.join("models").join("clip-vit-b32")
}

pub fn installed(dir: &Path) -> bool {
    FILES.iter().all(|file| dir.join(file.name).exists())
}

pub fn download_bytes() -> u64 {
    FILES.iter().map(|file| file.bytes).sum()
}

/// Turning smart search off gives the space back. The vectors stay in each index.
pub fn remove(dir: &Path) -> Result<()> {
    if dir.exists() {
        std::fs::remove_dir_all(dir)?;
    }
    Ok(())
}
