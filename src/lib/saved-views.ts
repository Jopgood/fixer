import { z } from "zod";

import type { Asset } from "@/lib/api/assets";
import type { BrowseSearch } from "@/lib/browse-search";
import { applyFilter, filterSchema } from "@/lib/filters";
import { applyQuickFilter, QUICK_FILTER_IDS } from "@/lib/quick-filters";
import { applySearch, parseQuery } from "@/lib/search";

/** Filters and a search the person named, stored in `.fixer/views` (mirrors `saved_view::SavedView`). */
export const savedViewSchema = z.object({
  /** Empty for a view not saved yet; the backend assigns one. */
  id: z.string(),
  name: z.string(),
  quick: z.enum(QUICK_FILTER_IDS).nullable().catch(null),
  filter: filterSchema.catch([]),
  search: z.string().trim(),
});

export type SavedView = z.infer<typeof savedViewSchema>;

type Narrowing = Pick<SavedView, "quick" | "filter" | "search">;

export const narrowingOf = ({ quick, filter = [], q = "" }: BrowseSearch): Narrowing => ({
  quick: quick ?? null,
  filter,
  search: q.trim(),
});

/** What opens the view in the URL. */
export const searchOf = ({ quick, filter, search }: Narrowing): BrowseSearch => ({
  quick: quick ?? undefined,
  filter: filter.length ? filter : undefined,
  q: search || undefined,
});

export const isNarrowed = ({ quick, filter, search }: Narrowing) =>
  quick !== null || filter.length > 0 || search !== "";

export function sameNarrowing(a: Narrowing, b: Narrowing): boolean {
  const key = ({ quick, filter, search }: Narrowing) =>
    JSON.stringify([
      quick,
      filter.map(({ property, values, not }) => [property, values, Boolean(not)]),
      search,
    ]);
  return key(a) === key(b);
}

/** How many photos a view shows. Undefined when it has search words: smart search would add to those. */
export function savedViewCount(assets: Asset[], { quick, filter, search }: Narrowing): number | undefined {
  const query = parseQuery(search);
  if (query.words) return undefined;
  return applyQuickFilter(applySearch(applyFilter(assets, filter), query), quick ?? undefined).length;
}
