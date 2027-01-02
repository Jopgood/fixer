import type { Asset, Suggestion } from "@/lib/api/assets";

export type View =
  | { kind: "all" | "favourites" | "deleted" }
  | { kind: "suggestions"; group: string | null }
  | { kind: "collection"; collectionId: string }
  | { kind: "saved"; viewId: string };

declare module "@tanstack/react-router" {
  interface StaticDataRouteOption {
    /** Each browse route names its grid view here. */
    view?: View["kind"];
  }
}

/** A suggestion's group key: `tag:dusk`, `place:Beacon Hill`. */
function suggestionKey(s: { kind: string; value: string }) {
  return `${s.kind}:${s.value}`;
}

/** An import is one folder. Empty for a photo at the top of the vault. */
export const folderOf = (asset: Asset) => asset.path.slice(0, Math.max(0, asset.path.lastIndexOf("/")));

/**
 * The photos a view shows, in order, before any filters. Recently Deleted is
 * given its own photos rather than the library's.
 */
export function selectViewAssets(assets: Asset[], view: View): Asset[] {
  switch (view.kind) {
    case "all":
    case "saved":
    case "deleted":
      return assets;
    case "favourites":
      return assets.filter((asset) => asset.favorite);
    case "collection":
      return assets.filter((asset) => asset.collections.includes(view.collectionId));
    case "suggestions":
      return assets
        .filter(
          (asset) =>
            asset.suggestions.length > 0 &&
            (!view.group || asset.suggestions.some((s) => suggestionKey(s) === view.group)),
        )
        .sort((a, b) => folderOf(a).localeCompare(folderOf(b)));
  }
}

export type SuggestionGroup = {
  key: string;
  kind: Exclude<Suggestion["kind"], "caption">;
  value: string;
  ids: number[];
};

/**
 * The Suggestions queue: each suggested tag or place with the photos waiting
 * on it, biggest first. Captions are per photo, so they don't group.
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
  return [...groups.values()].sort((a, b) => b.ids.length - a.ids.length || a.key.localeCompare(b.key));
}
