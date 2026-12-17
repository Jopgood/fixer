import type { Asset, Suggestion } from "@/lib/api/assets";
import type { BrowseTab } from "@/lib/browse-search";

/** The grid views in the sidebar. Each browse route declares one in `staticData`. */
export type ViewKind = "all" | "favourites" | "digital" | "suggestions" | "roll" | "collection";

declare module "@tanstack/react-router" {
  interface StaticDataRouteOption {
    view?: ViewKind;
  }
}

export type View =
  | { kind: "all" | "favourites" | "digital" }
  | { kind: "suggestions"; group: string | null }
  | { kind: "roll"; rollId: string }
  | { kind: "collection"; collectionId: string };

/** A suggestion's group key: `tag:dusk`, `place:Beacon Hill`. */
export function suggestionKey(s: { kind: string; value: string }) {
  return `${s.kind}:${s.value}`;
}

const byFrame = (a: Asset, b: Asset) => (a.frameNo ?? 0) - (b.frameNo ?? 0);

/** The photos a view shows, in order, before filters and tabs. */
export function selectViewAssets(assets: Asset[], view: View): Asset[] {
  switch (view.kind) {
    case "all":
      return assets;
    case "favourites":
      return assets.filter((asset) => asset.favorite);
    case "digital":
      return assets.filter((asset) => !asset.rollId);
    case "roll":
      return assets.filter((asset) => asset.rollId === view.rollId).sort(byFrame);
    case "collection":
      return assets.filter((asset) => asset.collections.includes(view.collectionId));
    case "suggestions":
      return assets
        .filter(
          (asset) =>
            asset.suggestions.length > 0 &&
            (!view.group || asset.suggestions.some((s) => suggestionKey(s) === view.group)),
        )
        .sort((a, b) => (a.rollId ?? "").localeCompare(b.rollId ?? "") || byFrame(a, b));
  }
}

export function selectTab(assets: Asset[], tab: BrowseTab): Asset[] {
  if (tab === "favourites") return assets.filter((asset) => asset.favorite);
  if (tab === "untagged") return assets.filter((asset) => asset.tags.length === 0);
  return assets;
}

export type SuggestionGroup = {
  key: string;
  kind: Exclude<Suggestion["kind"], "caption">;
  value: string;
  ids: number[];
};

/**
 * The Suggestions queue: each suggested tag or place with the frames waiting
 * on it, biggest first. Captions are per frame, so they don't group.
 */
export function suggestionGroups(assets: Asset[]): SuggestionGroup[] {
  const groups = new Map<string, SuggestionGroup>();
  for (const asset of assets) {
    for (const suggestion of asset.suggestions) {
      if (suggestion.kind === "caption") continue;
      const key = suggestionKey(suggestion);
      const group = groups.get(key) ?? { key, kind: suggestion.kind, value: suggestion.value, ids: [] };
      group.ids.push(asset.id);
      groups.set(key, group);
    }
  }
  return [...groups.values()].sort(
    (a, b) => b.ids.length - a.ids.length || a.key.localeCompare(b.key),
  );
}
