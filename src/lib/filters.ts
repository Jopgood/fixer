import { z } from "zod";

import type { Asset } from "@/lib/api/assets";
import type { RollWithCount } from "@/lib/api/rolls";
import { tagMatches, tagWithAncestors } from "@/lib/tags";

/** The filter bar. Empty strings and 0 mean "any". */
export const filterSchema = z.object({
  stock: z.string(),
  camera: z.string(),
  collection: z.string(),
  tag: z.string(),
  rating: z.number().int().min(0).max(5),
  /** Dates may be partial: `2026`, `2026-08`, `2026-08-14`. */
  from: z.string(),
  to: z.string(),
});

export type Filter = z.infer<typeof filterSchema>;

export const EMPTY_FILTER: Filter = {
  stock: "",
  camera: "",
  collection: "",
  tag: "",
  rating: 0,
  from: "",
  to: "",
};

export type RollsById = ReadonlyMap<string, RollWithCount>;

/** A photo's facts as the filters see them: a frame takes stock and camera from its roll. */
export function filterFacts(asset: Asset, rolls: RollsById) {
  const roll = asset.rollId ? rolls.get(asset.rollId) : undefined;
  return {
    stock: roll?.stock ?? "",
    camera: asset.setCamera || roll?.camera || asset.camera || "",
    date: asset.shotDate ?? "",
  };
}

/** Compare the prefix each side has, so `2026-08` falls between `2026` and `2026-09-01`. */
export function onOrAfter(date: string, from: string) {
  return !!date && date.slice(0, from.length) >= from;
}
export function onOrBefore(date: string, to: string) {
  return !!date && date.slice(0, to.length) <= to;
}

export function applyFilter(assets: Asset[], filter: Filter, rolls: RollsById): Asset[] {
  return assets.filter((asset) => {
    const facts = filterFacts(asset, rolls);
    return (
      (!filter.stock || facts.stock === filter.stock) &&
      (!filter.camera || facts.camera === filter.camera) &&
      (!filter.collection || asset.collections.includes(filter.collection)) &&
      (!filter.tag || asset.tags.some((tag) => tagMatches(tag, filter.tag))) &&
      asset.rating >= filter.rating &&
      (!filter.from || onOrAfter(facts.date, filter.from)) &&
      (!filter.to || onOrBefore(facts.date, filter.to))
    );
  });
}

function sortedUnique(values: string[]) {
  return [...new Set(values.filter(Boolean))].sort();
}

/**
 * What each picker offers: only values the photos in view actually have.
 * Tags include every parent, so picking `Places` finds all places.
 */
export function filterOptions(assets: Asset[], rolls: RollsById) {
  const facts = assets.map((asset) => filterFacts(asset, rolls));
  return {
    stocks: sortedUnique(facts.map((f) => f.stock)),
    cameras: sortedUnique(facts.map((f) => f.camera)),
    tags: sortedUnique(assets.flatMap((asset) => asset.tags.flatMap(tagWithAncestors))),
  };
}

/** Only the parts of a filter that narrow anything: what the URL keeps. */
export function compactFilter(filter: Filter): Partial<Filter> {
  return Object.fromEntries(
    Object.entries(filter).filter(([key, value]) => value !== EMPTY_FILTER[key as keyof Filter]),
  );
}
