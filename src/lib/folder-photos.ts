import type { FolderPhoto, LeftOut, Source } from "@/lib/api/sources";
import { formatMonth, formatWeekday } from "@/lib/format";

/** Both ends are included whole. A photo with no date is only in a range with no ends (`in_range` in Rust). */
export function isInRange(takenAt: string | null, from: string, to: string): boolean {
  if (!from && !to) return true;
  if (!takenAt) return false;
  return takenAt >= from && (!to || takenAt.slice(0, to.length) <= to);
}

export type PhotoGroup = { key: string; title: string; photos: FolderPhoto[] };

/** Newest first, those with no date last. `unit` is how much of the date a group shares. */
function groupByDate(photos: FolderPhoto[], unit: "day" | "month"): PhotoGroup[] {
  const groups = new Map<string, FolderPhoto[]>();
  for (const photo of photos) {
    const key = photo.takenAt?.slice(0, unit === "day" ? 10 : 7) ?? "";
    const group = groups.get(key);
    if (group) group.push(photo);
    else groups.set(key, [photo]);
  }
  const title = unit === "day" ? formatWeekday : formatMonth;
  return [...groups]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([key, group]) => ({
      key,
      title: key ? title(`${key.padEnd(10, "-01")}T00:00`) : "No date",
      photos: group.sort((a, b) => (b.takenAt ?? "").localeCompare(a.takenAt ?? "")),
    }));
}

export const groupByDay = (photos: FolderPhoto[]) => groupByDate(photos, "day");
export const groupByMonth = (photos: FolderPhoto[]) => groupByDate(photos, "month");

export const wasDeleted = ({ status }: FolderPhoto) =>
  status === "recentlyDeleted" || status === "deletedForGood";

export const DELETED_TABS = ["recent", "gone"] as const;
export type DeletedTab = (typeof DELETED_TABS)[number];

export const DELETED_STATUS: Record<DeletedTab, FolderPhoto["status"]> = {
  recent: "recentlyDeleted",
  gone: "deletedForGood",
};

/** New photos come in unless unticked, ones deleted before only if ticked. `changed` is what the person clicked. */
export function isChosen({ path, status }: FolderPhoto, changed: ReadonlySet<string>): boolean {
  return status !== "inVault" && (status === "new") !== changed.has(path);
}

/** `changed` after ticking or unticking `photos` together. */
export function choose(
  changed: ReadonlySet<string>,
  photos: FolderPhoto[],
  chosen: boolean,
): ReadonlySet<string> {
  const next = new Set(changed);
  for (const photo of photos) {
    if (isChosen(photo, next) === chosen) continue;
    if (!next.delete(photo.path)) next.add(photo.path);
  }
  return next;
}

/** The new photos a source starting at `from` would otherwise bring in the next time it syncs. */
export function leftOutOf(photos: FolderPhoto[], chosen: FolderPhoto[], from: string): Source["leftOut"] {
  const taken = new Set(chosen);
  return photos
    .filter((photo) => photo.status === "new" && !taken.has(photo) && isInRange(photo.takenAt, from, ""))
    .map(({ path, takenAt }) => ({ path, takenAt }));
}

const leftOutKey = ({ path, takenAt }: LeftOut) => JSON.stringify([path, takenAt]);

/** What would leave `photo` out: see `LeftOut` in Rust. */
const leavingOut = ({ path, takenAt }: FolderPhoto) =>
  [takenAt, null].map((time) => leftOutKey({ path, takenAt: time }));

/** The photos a source leaves out, as `changed` for `isChosen`. */
export function unticked(photos: FolderPhoto[], leftOut: LeftOut[]): ReadonlySet<string> {
  const left = new Set(leftOut.map(leftOutKey));
  return new Set(
    photos.filter((photo) => leavingOut(photo).some((key) => left.has(key))).map(({ path }) => path),
  );
}

/** What a source leaves out after ticking or unticking `photos` together. */
export function leaveOut(leftOut: LeftOut[], photos: FolderPhoto[], chosen: boolean): LeftOut[] {
  const changing = new Set(photos.flatMap(leavingOut));
  const others = leftOut.filter((left) => !changing.has(leftOutKey(left)));
  return chosen ? others : [...others, ...photos.map(({ path, takenAt }) => ({ path, takenAt }))];
}

export const fileName = (path: string) => path.slice(path.lastIndexOf("/") + 1);

/** A whole disk, such as a camera's card, or a folder on one. */
export const isCard = (path: string) => /^\/Volumes\/[^/]+\/?$/.test(path);

export const placeNoun = (path: string) => (isCard(path) ? "card" : "folder");

/** With the home folder as `~`. */
export const homePath = (path: string) => path.replace(/^\/Users\/[^/]+/, "~");
