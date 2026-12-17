import { createStore, useSelector } from "@tanstack/react-store";

import type { Progress } from "@/lib/api/library";

/** How long an arriving answer's sweep plays on its tile (matches --animate-sweep). */
const ARRIVAL_MS = 1200;

type ActivityState = {
  /** The running import or AI batch, for the bar across the top. */
  progress: Progress | null;
  /** Frames whose AI answer just came back. */
  arrivingIds: ReadonlySet<number>;
};

const initialActivity: ActivityState = {
  progress: null,
  arrivingIds: new Set(),
};

export const activityStore = createStore(initialActivity, ({ setState }) => ({
  setProgress: (progress: Progress | null) => setState((s) => ({ ...s, progress })),
  markArrived: (id: number) => {
    setState((s) => ({ ...s, arrivingIds: new Set(s.arrivingIds).add(id) }));
    setTimeout(
      () =>
        setState((s) => {
          const arrivingIds = new Set(s.arrivingIds);
          arrivingIds.delete(id);
          return { ...s, arrivingIds };
        }),
      ARRIVAL_MS,
    );
  },
}));

export function useActivity<T>(select: (state: ActivityState) => T): T {
  return useSelector(activityStore, select);
}
