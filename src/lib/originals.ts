import type { Asset } from "@/lib/api/assets";
import type { SourceState, SourceSync } from "@/lib/api/sources";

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

/** A source's photos: the ones linked, and the ones copied from it into the vault. */
export function sourcePhotos<T extends Pick<Asset, "path" | "link" | "importedAt">>(
  assets: T[],
  sourceId: string,
  syncs: Pick<SourceSync, "importedAt" | "folders" | "replacedLinks">[],
): { linked: T[]; copied: T[] } {
  // A sync gives its photos the time it's recorded under. Replacing a link keeps the time the photo had.
  const times = new Set(syncs.map((sync) => sync.importedAt));
  const folders = syncs.filter((sync) => sync.replacedLinks).flatMap((sync) => sync.folders);
  return {
    linked: assets.filter(({ link }) => link?.source === sourceId),
    copied: assets.filter(
      ({ path, link, importedAt }) =>
        !link && (times.has(importedAt) || folders.some((folder) => path.startsWith(`${folder}/`))),
    ),
  };
}

/** Linked photos whose originals can be copied into the vault now, by downloading them if need be. */
export function copyable<T extends Linked>(assets: T[], sources: Parameters<typeof originalState>[1]): T[] {
  return assets.filter((asset) => ["here", "onlineOnly"].includes(originalState(asset, sources)));
}
