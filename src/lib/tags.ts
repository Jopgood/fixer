/**
 * Tags are hierarchical, written with `|` between levels (`Places|Boston`),
 * the convention Lightroom and the XMP `lr:hierarchicalSubject` field use.
 */

const PLACES = "Places";

/** A photo's place is filed as a tag under `Places`. */
export function isPlace(tag: string): boolean {
  return tagMatches(tag, PLACES);
}

/** `["dusk", "Places|US|Boston"]` → `US | Boston`, as it's typed; empty if none. */
export function placeOf(tags: string[]): string {
  const place = tags.find((tag) => tag.startsWith(`${PLACES}|`));
  return place
    ? place
        .slice(PLACES.length + 1)
        .split("|")
        .join(" | ")
    : "";
}

/** ` Places | Boston ` → `Places|Boston`. Empty levels are dropped. */
export function normaliseTag(tag: string): string {
  return tag
    .split("|")
    .map((part) => part.trim())
    .filter(Boolean)
    .join("|");
}

/** `Places|Boston` → `Boston`: what a chip shows. */
export function tagLeaf(tag: string): string {
  return tag.split("|").pop() ?? tag;
}

/** `Places|Boston` → `Places › Boston`: what a menu shows. */
export function tagLabel(tag: string): string {
  return tag.split("|").join(" › ");
}

/** `Places|US|Boston` → `Places`, `Places|US`, `Places|US|Boston`. */
export function tagWithAncestors(tag: string): string[] {
  const parts = tag.split("|");
  return parts.map((_, i) => parts.slice(0, i + 1).join("|"));
}

/** Whether `tag` is `parent` or nested under it: `Places` matches `Places|Boston`. */
export function tagMatches(tag: string, parent: string): boolean {
  return tag === parent || tag.startsWith(`${parent}|`);
}
