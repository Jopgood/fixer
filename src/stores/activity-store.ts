import { createStore, useSelector } from "@tanstack/react-store";

import type { Progress } from "@/lib/api/library";

/** How long an arriving answer's sweep plays on its tile (matches --animate-sweep). */
const ARRIVAL_MS = 1200;

type Downloads = Progress & { sourceId: string; stopping: boolean };

type ActivityState = {
  /** The running import or AI batch, for the bar across the top. */
  progress: Progress | null;
  /** How far the running import is, or the source syncing by itself, which the bar leaves out. */
  importProgress: Progress | null;
  /** Online-only originals being downloaded. */
  downloads: Downloads | null;
  /** Photos the last sync left out because they were deleted before, when it brought in nothing. */
  skipped: { sourceId: string; count: number } | null;
  /** A sync is reading photos that are new or changed. */
  readingPhotos: boolean;
  /** Photos whose AI answer just came back. */
  arrivingIds: ReadonlySet<number>;
};

const initialActivity: ActivityState = {
  progress: null,
  importProgress: null,
  downloads: null,
  skipped: null,
  readingPhotos: false,
  arrivingIds: new Set(),
};

export const activityStore = createStore(initialActivity, ({ setState }) => ({
  setProgress: (progress: Progress | null) => setState((s) => ({ ...s, progress })),
  setImportProgress: (importProgress: Progress | null) => setState((s) => ({ ...s, importProgress })),
  setDownloads: (downloads: Downloads | null) => setState((s) => ({ ...s, downloads })),
  setSkipped: (skipped: ActivityState["skipped"]) => setState((s) => ({ ...s, skipped })),
  setReadingPhotos: (readingPhotos: boolean) => setState((s) => ({ ...s, readingPhotos })),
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
