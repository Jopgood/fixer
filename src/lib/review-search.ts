import { z } from "zod";

/** The review's own search params: how its photos are gone through, and which its grid shows. */
export const reviewSearchSchema = z.object({
  /** Absent for the grid. */
  view: z.enum(["one"]).optional().catch(undefined),
  /** Absent for all of them. */
  decision: z.enum(["waiting", "kept", "removed", "skipped"]).optional().catch(undefined),
});

export type ReviewSearch = z.infer<typeof reviewSearchSchema>;
