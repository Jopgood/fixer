import { z } from "zod";

import { filterSchema } from "@/lib/filters";
import { QUICK_FILTER_IDS } from "@/lib/quick-filters";

/**
 * Search params shared by every grid view. They live in the URL so that
 * leaving a view resets them and Back restores them.
 */
export const browseSearchSchema = z.object({
  /** The quick filter that is on; absent for All. */
  quick: z.enum(QUICK_FILTER_IDS).optional().catch(undefined),
  /** The filter chips. */
  filter: filterSchema.optional().catch(undefined),
  /** The search box: filter tokens and words, as `lib/search` reads them. */
  q: z.string().optional().catch(undefined),
  /** The Suggestions view's open group, `kind:value` (`tag:dusk`). */
  group: z.string().optional().catch(undefined),
});

export type BrowseSearch = z.infer<typeof browseSearchSchema>;
