import type { Asset } from "@/lib/api/assets";

const DAY_MS = 86_400_000;

/** What clearing out after `days` would take from Recently Deleted now. It never takes linked photos. */
export function dueForClearing(deleted: Asset[], days: number, now = Date.now()): Asset[] {
  return deleted.filter(
    ({ deletedAt, link }) => !link && deletedAt && Date.parse(deletedAt) < now - days * DAY_MS,
  );
}
