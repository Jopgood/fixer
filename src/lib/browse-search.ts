import { z } from "zod";

import { filterSchema } from "@/lib/filters";

/** The tabs over a grid. */
export const BROWSE_TABS = ["all", "favourites", "untagged"] as const;
export type BrowseTab = (typeof BROWSE_TABS)[number];

/**
 * Search params shared by every grid view. They live in the URL so that
 * leaving a view resets them and Back restores them.
 */
export const browseSearchSchema = z.object({
  tab: z.enum(BROWSE_TABS).default("all").catch("all"),
  /**
   * Absent: the filter bar is hidden. Only the parts that are set, so URLs
   * stay short; `useBrowseSearch` fills in the rest.
   */
  filter: filterSchema.partial().optional().catch(undefined),
  /** The search box: filter tokens and words, as `lib/search` reads them. */
  q: z.string().optional().catch(undefined),
  /** The Suggestions view's open group, `kind:value` (`tag:dusk`). */
  group: z.string().optional().catch(undefined),
});

export type BrowseSearch = z.infer<typeof browseSearchSchema>;
