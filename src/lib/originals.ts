import type { Asset } from "@/lib/api/assets";
import type { SourceState } from "@/lib/api/sources";

/** Where a photo's original file is now. */
export type OriginalState = "vault" | "here" | "offline" | "onlineOnly" | "missing";

type Linked = Pick<Asset, "link">;

export function linkedSource<T extends Pick<SourceState, "id">>({ link }: Linked, sources: T[]) {
  return link ? sources.find((source) => source.id === link.source) : undefined;
}

export function originalState(
  asset: Linked,
  sources: Pick<SourceState, "id" | "connected">[],
): OriginalState {
  if (!asset.link) return "vault";
  return linkedSource(asset, sources)?.connected ? asset.link.original : "offline";
}

/** Online-only photos that have never been downloaded, so there is nothing to show of them. */
export function withoutPreview<T extends Pick<Asset, "link" | "thumb">>(assets: T[]) {
  return assets.filter((asset) => asset.link?.original === "onlineOnly" && !asset.thumb);
}

export function totalSize(assets: Linked[]): number {
  return assets.reduce((sum, { link }) => sum + (link?.size ?? 0), 0);
}
