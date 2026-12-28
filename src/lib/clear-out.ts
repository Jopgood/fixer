import type { Asset } from "@/lib/api/assets";

const DAY_MS = 86_400_000;

/** The photos in Recently Deleted that clearing out after `days` would take now. */
export function dueForClearing(deleted: Asset[], days: number, now = Date.now()): Asset[] {
  return deleted.filter(({ deletedAt }) => deletedAt && Date.parse(deletedAt) < now - days * DAY_MS);
}
