import { createStore, useSelector } from "@tanstack/react-store";

import type { Decide } from "@/lib/api/assets";

/** One step of a review, as the decisions that take it back: photos decided together may have differed before. */
export type ReviewStep = Decide[];

const initial: { steps: ReviewStep[] } = { steps: [] };

/** What Undo goes back through while a review is open. */
export const reviewStore = createStore(initial, ({ setState }) => ({
  clear: () => setState(() => initial),
  add: (step: ReviewStep) => setState(({ steps }) => ({ steps: [...steps, step] })),
  /** For one that failed partway: `saved` is the part there is to undo. */
  trim: (step: ReviewStep, saved: ReviewStep) =>
    setState(({ steps }) => ({
      steps: steps.flatMap((other) => (other !== step ? [other] : saved.length > 0 ? [saved] : [])),
    })),
  drop: (step: ReviewStep) => setState(({ steps }) => ({ steps: steps.filter((other) => other !== step) })),
}));

export function useLastReviewStep(): ReviewStep | undefined {
  return useSelector(reviewStore, (s) => s.steps.at(-1));
}
