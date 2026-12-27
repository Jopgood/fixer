//! AI suggestions from Claude. Off by default: nothing leaves the Mac until the person
//! turns it on, saves a key and confirms a run. What it sends is limited to a
//! metadata-free copy of the frame and the context in `request::Context`.

mod answer;
mod client;
pub mod keychain;
mod models;
mod request;
mod settings;

pub use answer::parse;
pub use client::{call, client};
pub use models::{MODELS, estimate, model};
pub use request::{Context, request};
pub use settings::{Provider, Settings};
