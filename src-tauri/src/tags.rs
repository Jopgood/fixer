//! Tags are hierarchical, written with `|` between levels (`Places|Boston`), the
//! convention Lightroom and the XMP `lr:hierarchicalSubject` field use.

/// Accepted places are filed as nested tags under this one.
pub const PLACES: &str = "Places";

/// ` Places | Boston ` → `Places|Boston`. Empty levels are dropped.
pub fn normalise(tag: &str) -> String {
    tag.split('|').map(str::trim).filter(|level| !level.is_empty()).collect::<Vec<_>>().join("|")
}

/// `Places` itself or any tag under it: a photo's place.
pub fn is_place(tag: &str) -> bool {
    tag.strip_prefix(PLACES).is_some_and(|rest| rest.is_empty() || rest.starts_with('|'))
}

/// `Places|Boston` → `Boston`: the name a flat keyword list (`dc:subject`) gets.
pub fn leaf(tag: &str) -> &str {
    tag.rsplit('|').next().unwrap_or(tag)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalises_and_finds_the_leaf() {
        assert_eq!(normalise(" Places | Boston "), "Places|Boston");
        assert_eq!(normalise("Places||Boston|"), "Places|Boston");
        assert_eq!(normalise("  "), "");
        assert_eq!(leaf("Places|US|Boston"), "Boston");
        assert_eq!(leaf("dusk"), "dusk");
        assert!(is_place("Places|US|Boston") && is_place("Places"));
        assert!(!is_place("Placesetting") && !is_place("dusk"));
    }
}
