import { createStore, useSelector } from "@tanstack/react-store";

import type { ReviewDecision } from "@/lib/api/assets";

/** One step of a review: the photos decided together, and what each was before. */
export type ReviewStep = { ids: number[]; before: ReviewDecision };

const initial: { steps: ReviewStep[] } = { steps: [] };

/** What Undo goes back through while a review is open. */
export const reviewStore = createStore(initial, ({ setState }) => ({
  clear: () => setState(() => initial),
  add: (step: ReviewStep) => setState(({ steps }) => ({ steps: [...steps, step] })),
  drop: (step: ReviewStep) => setState(({ steps }) => ({ steps: steps.filter((other) => other !== step) })),
}));

export function useLastReviewStep(): ReviewStep | undefined {
  return useSelector(reviewStore, (s) => s.steps.at(-1));
}
