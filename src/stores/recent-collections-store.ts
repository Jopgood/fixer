import { createStore, useSelector } from "@tanstack/react-store";

const KEY = "recent-collections";
const KEPT = 20;

/** Ids of the collections photos were last added to, newest first. Kept between launches, on this Mac. */
export const recentCollectionsStore = createStore(
  localStorage.getItem(KEY)?.split(",") ?? [],
  ({ setState }) => ({
    used: (id: string) => setState((ids) => [id, ...ids.filter((other) => other !== id)].slice(0, KEPT)),
  }),
);

recentCollectionsStore.subscribe((ids) => localStorage.setItem(KEY, ids.join(",")));

export function useRecentCollections(): string[] {
  return useSelector(recentCollectionsStore, (ids) => ids);
}
