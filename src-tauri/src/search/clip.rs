use super::FILES;
use crate::error::{Error, Result};
use ort::session::Session;
use ort::value::Tensor;
use std::path::Path;
use std::sync::{Mutex, PoisonError};
use tokenizers::{EncodeOptions, Tokenizer};

/// CLIP's input size, and the mean and spread of each colour it was trained on.
const SIZE: u32 = 224;
const MEAN: [f32; 3] = [0.481_454_66, 0.457_827_5, 0.408_210_73];
const STD: [f32; 3] = [0.268_629_54, 0.261_302_6, 0.275_777_1];
/// The text model reads at most this many tokens.
const MAX_TOKENS: usize = 77;

pub struct Clip {
    // ONNX Runtime runs a session through `&mut`.
    vision: Mutex<Session>,
    text: Mutex<Session>,
    tokenizer: Tokenizer,
}

impl Clip {
    pub fn load(dir: &Path) -> Result<Clip> {
        let [vision, text, tokenizer] = FILES.map(|file| dir.join(file.name));
        let env = ort::init().with_telemetry(false).build().map_err(failed)?;
        let session =
            |model: &Path| Session::builder(&env).and_then(|mut b| b.commit_from_file(model)).map_err(failed);
        Ok(Clip {
            vision: Mutex::new(session(&vision)?),
            text: Mutex::new(session(&text)?),
            tokenizer: tokenizers::from_file(tokenizer).map_err(failed)?,
        })
    }

    /// A photo's vector, of length 1, from an image file (the grid thumbnail).
    pub fn embed_image(&self, image: &Path) -> Result<Vec<f32>> {
        let pixels = image::open(image)
            .map_err(failed)?
            .resize_to_fill(SIZE, SIZE, image::imageops::FilterType::CatmullRom)
            .to_rgb8();
        // Planar: all the red, then green, then blue, each normalised.
        let area = (SIZE * SIZE) as usize;
        let mut planes = vec![0.0; 3 * area];
        for (i, pixel) in pixels.pixels().enumerate() {
            for c in 0..3 {
                planes[c * area + i] = (f32::from(pixel[c]) / 255.0 - MEAN[c]) / STD[c];
            }
        }
        let input = Tensor::from_array(([1, 3, SIZE as usize, SIZE as usize], planes)).map_err(failed)?;
        let mut vision = self.vision.lock().unwrap_or_else(PoisonError::into_inner);
        let outputs = vision.run(ort::inputs!["pixel_values" => input]).map_err(failed)?;
        unit(outputs["image_embeds"].try_extract_tensor::<f32>().map_err(failed)?.1)
    }

    /// A phrase's vector, of length 1.
    pub fn embed_text(&self, text: &str) -> Result<Vec<f32>> {
        let encodings = self.tokenizer.encode(text, &EncodeOptions::default()).wait().map_err(failed)?;
        let mut ids: Vec<i64> = encodings[0].ids().iter().map(|&id| i64::from(id)).collect();
        // The text model reads its answer at the end-of-text token, so a cut keeps it.
        if ids.len() > MAX_TOKENS {
            let end = ids[ids.len() - 1];
            ids.truncate(MAX_TOKENS - 1);
            ids.push(end);
        }
        let input = Tensor::from_array(([1, ids.len()], ids)).map_err(failed)?;
        let mut session = self.text.lock().unwrap_or_else(PoisonError::into_inner);
        let outputs = session.run(ort::inputs!["input_ids" => input]).map_err(failed)?;
        unit(outputs["text_embeds"].try_extract_tensor::<f32>().map_err(failed)?.1)
    }
}

fn unit(vector: &[f32]) -> Result<Vec<f32>> {
    let length = vector.iter().map(|x| x * x).sum::<f32>().sqrt();
    if length == 0.0 {
        return Err(Error::Search("Smart search got an empty answer.".into()));
    }
    Ok(vector.iter().map(|x| x / length).collect())
}

fn failed(e: impl std::fmt::Display) -> Error {
    Error::Search(format!("Smart search failed: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Needs the model: `FIXER_CLIP=<folder with the downloaded files> cargo test -- --ignored`.
    #[test]
    #[ignore]
    fn matches_a_photo_to_its_description() {
        let clip = Clip::load(Path::new(&std::env::var("FIXER_CLIP").unwrap())).unwrap();
        let dir = tempfile::tempdir().unwrap();
        let red = dir.path().join("red.jpg");
        image::RgbImage::from_pixel(300, 200, image::Rgb([220, 20, 20])).save(&red).unwrap();
        let photo = clip.embed_image(&red).unwrap();
        let score = |text: &str| -> f32 {
            clip.embed_text(text).unwrap().iter().zip(&photo).map(|(a, b)| a * b).sum()
        };
        let (right, wrong) = (score("a plain red picture"), score("a dog on a beach"));
        println!("right {right} wrong {wrong}");
        assert!(right > wrong);
    }
}
