import type { Asset, AssetEdit, Suggestion } from "@/lib/api/assets";
import { normaliseTag } from "@/lib/tags";

/** One waiting suggestion, by what it says rather than where it sits in a list. */
export type SuggestionPick = Pick<Suggestion, "kind" | "value">;

/** Accepted places are filed as nested tags under this one. */
export const PLACES_TAG = "Places";

/**
 * The same change `edit_assets` makes to a sidecar, made to a cached photo.
 * Keep in step with `Sidecar::apply` in src-tauri/src/vault/edit.rs.
 */
export function applyEdit(asset: Asset, edit: AssetEdit): Asset {
  switch (edit.kind) {
    case "rating":
      return { ...asset, rating: Math.max(0, Math.min(5, edit.value)) };
    case "favorite":
      return { ...asset, favorite: edit.value };
    case "title":
      return { ...asset, title: edit.value.trim() || null };
    case "caption":
      return { ...asset, caption: edit.value.trim() || null };
    case "addTags": {
      const added = edit.value.map(normaliseTag).filter(Boolean);
      return { ...asset, tags: [...new Set([...asset.tags, ...added])] };
    }
    case "removeTags":
      return { ...asset, tags: asset.tags.filter((tag) => !edit.value.includes(tag)) };
    case "addToCollection":
      return asset.collections.includes(edit.value)
        ? asset
        : { ...asset, collections: [...asset.collections, edit.value] };
    case "removeFromCollection":
      return { ...asset, collections: asset.collections.filter((id) => id !== edit.value) };
  }
}

/**
 * The same review `review_suggestions` makes, made to a cached photo: the
 * matching suggestions go, and accepted ones become a caption or tags.
 * Keep in step with `Sidecar::accept` and `Sidecar::reject` in src-tauri/src/vault/suggestion.rs.
 */
export function applyReview(asset: Asset, accept: boolean, pick?: SuggestionPick): Asset {
  const matches = (s: Suggestion) => !pick || (s.kind === pick.kind && s.value === pick.value);
  let next: Asset = { ...asset, suggestions: asset.suggestions.filter((s) => !matches(s)) };
  if (!accept) return next;

  for (const suggestion of asset.suggestions.filter(matches)) {
    if (suggestion.kind === "caption") {
      next = { ...next, caption: suggestion.value };
    } else {
      const tag =
        suggestion.kind === "place" ? `${PLACES_TAG}|${suggestion.value}` : suggestion.value;
      next = applyEdit(next, { kind: "addTags", value: [tag] });
    }
  }
  return next;
}
