import { z } from "zod";

import { ALIKE_LEVELS } from "@/lib/similar";

/** The review's own search params: how its photos are gone through, and which are shown together. */
export const reviewSearchSchema = z.object({
  /** Absent for the grid. */
  view: z.enum(["one", "similar"]).optional().catch(undefined),
  /** How alike the photos in a group are. Absent for the usual. */
  alike: z.enum(ALIKE_LEVELS).optional().catch(undefined),
  /** Which the grid shows. Absent for all of them. */
  decision: z.enum(["waiting", "kept", "removed", "skipped"]).optional().catch(undefined),
});

export type ReviewView = "grid" | "one" | "similar";

export type ReviewSearch = z.infer<typeof reviewSearchSchema>;
