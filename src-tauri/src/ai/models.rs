//! The Claude models a person can choose, and what a run costs on each.

pub struct Model {
    pub id: &'static str,
    pub label: &'static str,
    /// List price, dollars per million tokens.
    pub input: f64,
    pub output: f64,
}

/// The first is the default.
pub const MODELS: [Model; 4] = [
    Model { id: "claude-opus-5-5", label: "Claude Opus 5.5", input: 4.0, output: 20.0 },
    Model { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", input: 2.0, output: 10.0 },
    Model { id: "claude-haiku-5-5", label: "Claude Haiku 5.5", input: 0.10, output: 0.50 },
    // Older, but open to every Bedrock account; AWS limits who gets the ones above.
    Model { id: "claude-haiku-4-5", label: "Claude Haiku 4.5", input: 1.0, output: 5.0 },
];

/// The model with this id, or the default if it's no longer offered.
pub fn model(id: &str) -> &'static Model {
    MODELS.iter().find(|m| m.id == id).unwrap_or(&MODELS[0])
}

/// Rough cost in dollars of sending `frames` frames.
/// ponytail: fixed per-frame token guess (≈1,300 in, ≈300 out); swap in measured usage later.
pub fn estimate(model_id: &str, frames: usize) -> f64 {
    let m = model(model_id);
    frames as f64 * (1300.0 * m.input + 300.0 * m.output) / 1e6
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn estimates() {
        assert!((estimate("claude-opus-5-5", 36) - 0.40).abs() < 0.01);
        assert!(estimate("claude-haiku-5-5", 36) < 0.02);
        assert_eq!(model("retired-model").id, MODELS[0].id);
    }
}
