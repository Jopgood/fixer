import type { Asset, Suggestion } from "@/lib/api/assets";
import { isPlace } from "@/lib/tags";

/** The one-click filters under the top bar. Each view chooses which it shows. */
export const QUICK_FILTER_IDS = [
  "favourites",
  "untagged",
  "no-collection",
  "film",
  "top-rated",
  "tags",
  "places",
  "captions",
] as const;
export type QuickFilterId = (typeof QUICK_FILTER_IDS)[number];

const suggests = (kind: Suggestion["kind"]) => (asset: Asset) =>
  asset.suggestions.some((suggestion) => suggestion.kind === kind);

export const QUICK_FILTERS: Record<QuickFilterId, { label: string; matches: (asset: Asset) => boolean }> = {
  favourites: { label: "Favourites", matches: (asset) => asset.favorite },
  // A place has its own field, so it doesn't count as tagging.
  untagged: { label: "Untagged", matches: (asset) => asset.tags.every(isPlace) },
  "no-collection": { label: "No collection", matches: (asset) => asset.collections.length === 0 },
  film: { label: "Film", matches: (asset) => asset.stock !== null },
  "top-rated": { label: "4★ and up", matches: (asset) => asset.rating >= 4 },
  tags: { label: "Tags", matches: suggests("tag") },
  places: { label: "Places", matches: suggests("place") },
  captions: { label: "Captions", matches: suggests("caption") },
};

/** Offered wherever a view can hold any photo in the library. */
export const LIBRARY_QUICK_FILTERS: readonly QuickFilterId[] = [
  "favourites",
  "untagged",
  "no-collection",
  "film",
];

export function applyQuickFilter(assets: Asset[], quick: QuickFilterId | undefined): Asset[] {
  return quick ? assets.filter(QUICK_FILTERS[quick].matches) : assets;
}

/** Leaves out filters that match none or all of the photos in view, unless one is on. */
export function usefulQuickFilters(
  ids: readonly QuickFilterId[],
  inView: Asset[],
  active: QuickFilterId | undefined,
): QuickFilterId[] {
  return ids.filter((id) => {
    const count = applyQuickFilter(inView, id).length;
    return id === active || (count > 0 && count < inView.length);
  });
}
