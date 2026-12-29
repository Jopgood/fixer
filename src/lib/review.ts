import type { Asset, Decide, ReviewDecision } from "@/lib/api/assets";
import { formatDate, formatDayAndTime, formatWeekday } from "@/lib/format";

/** The photos one import put up for review. */
export type ReviewBatch = {
  importedAt: string;
  /** The import's folder, without its date. */
  name: string;
  /** Oldest first, decided or not. */
  photos: Asset[];
  counts: Record<ReviewDecision, number>;
};

export const DECISION_LABELS: Record<ReviewDecision, string> = {
  kept: "Kept",
  removed: "Removed",
  skipped: "Skipped",
  waiting: "",
};

/** A photo deleted anywhere in Fixer counts as removed. */
export function decisionOf({ deletedAt, review }: Asset): ReviewDecision {
  if (deletedAt) return "removed";
  return review === "waiting" || review === "skipped" ? review : "kept";
}

/** Waiting, or skipped to come back to. */
export function isUndecided(asset: Asset): boolean {
  return isOpen(decisionOf(asset));
}

const isOpen = (decision: ReviewDecision) => decision === "waiting" || decision === "skipped";

/** What was decided about a photo: `decisionOf`, or one that counts decisions still being saved. */
type Decided = (photo: Asset) => ReviewDecision;

export const undecidedIn = ({ counts }: ReviewBatch) => counts.waiting + counts.skipped;

export const batchLabel = ({ name, importedAt }: ReviewBatch) => `${name} · ${formatDayAndTime(importedAt)}`;

/** From the folder inside the year's: an import keeps its own subfolders below that. */
function importName(path: string): string {
  const [year = "", folder = year] = path.split("/").slice(0, -1);
  return folder.replace(/^\d{4}-\d{2}-\d{2} /, "");
}

const byName = new Intl.Collator(undefined, { numeric: true });

/** With no date, last. */
function byDateTaken(a: Asset, b: Asset): number {
  if (a.shotDate === b.shotDate) return byName.compare(a.originalFilename, b.originalFilename);
  if (!a.shotDate || !b.shotDate) return a.shotDate ? -1 : 1;
  return a.shotDate < b.shotDate ? -1 : 1;
}

const grouped = new WeakMap<Asset[], ReviewBatch[]>();

/** Every import that asked for a review, the newest first. Worked out once for each list of photos. */
export function reviewBatches(assets: Asset[]): ReviewBatch[] {
  const batches = grouped.get(assets) ?? groupByImport(assets);
  grouped.set(assets, batches);
  return batches;
}

function groupByImport(assets: Asset[]): ReviewBatch[] {
  const batches = new Map<string, ReviewBatch>();
  for (const asset of assets) {
    if (!asset.review) continue;
    const batch = batches.get(asset.importedAt) ?? {
      importedAt: asset.importedAt,
      name: importName(asset.path),
      photos: [],
      counts: { kept: 0, removed: 0, skipped: 0, waiting: 0 },
    };
    batch.photos.push(asset);
    batch.counts[decisionOf(asset)] += 1;
    batches.set(asset.importedAt, batch);
  }
  for (const batch of batches.values()) batch.photos.sort(byDateTaken);
  return [...batches.values()].sort((a, b) => b.importedAt.localeCompare(a.importedAt));
}

/** The next photo still to decide after this one; going back over some lands where you left off. */
export function nextUndecided(photos: Asset[], id: number, decide: Decided): Asset | undefined {
  return photos
    .slice(photos.findIndex((photo) => photo.id === id) + 1)
    .find((photo) => isOpen(decide(photo)));
}

/** This photo, or the one nearest where it was once it's no longer on show: the next, or else the last. */
export function nearestShown(before: Asset[], shown: Asset[], id: number): Asset | undefined {
  const ids = new Set(shown.map((photo) => photo.id));
  const at = before.findIndex((photo) => photo.id === id);
  const stays = (photo: Asset) => ids.has(photo.id);
  return at < 0 ? undefined : (before.slice(at).find(stays) ?? before.slice(0, at).findLast(stays));
}

/** Where a review starts or picks up again. */
export const firstWaiting = (photos: Asset[], decide: Decided) =>
  photos.find((photo) => decide(photo) === "waiting");

/** Skipped photos were left on purpose, so they wait until they're all that's left. */
export function leftToDecide(photos: Asset[], decide: Decided): Asset[] {
  const waiting = photos.filter((photo) => decide(photo) === "waiting");
  return waiting.length > 0 ? waiting : photos.filter((photo) => decide(photo) === "skipped");
}

/** What ticking `photos` together ticks: any still to decide, or keeping them would bring back those removed. */
export function tickedTogether(photos: Asset[], decide: Decided): Asset[] {
  const left = leftToDecide(photos, decide);
  return left.length > 0 ? left : photos;
}

/** What a range ticks: keeping it mustn't bring back photos removed along the way. */
export function tickedInRange(photos: Asset[], decide: Decided): Asset[] {
  const present = photos.filter((photo) => decide(photo) !== "removed");
  return present.length > 0 ? present : photos;
}

/** The part of a step that takes back only the photos in `ids`. */
export function stepFor(step: Decide[], ids: ReadonlySet<number>): Decide[] {
  return step
    .map((undoing) => ({ ...undoing, ids: undoing.ids.filter((id) => ids.has(id)) }))
    .filter((undoing) => undoing.ids.length > 0);
}

export type ReviewRow = { key: string; photos: Asset[] } & (
  { kind: "day"; title: string } | { kind: "photos" }
);

/** The grid's rows for photos in date order: a heading for each day, then its photos. */
export function reviewRows(photos: Asset[], columns: number): ReviewRow[] {
  const days = new Map<string, Asset[]>();
  for (const photo of photos) {
    const day = photo.shotDate?.slice(0, 10) ?? "";
    const sameDay = days.get(day);
    if (sameDay) sameDay.push(photo);
    else days.set(day, [photo]);
  }
  return [...days].flatMap(([day, photos]): ReviewRow[] => [
    { kind: "day", key: `day ${day}`, title: dayTitle(day), photos },
    ...Array.from({ length: Math.ceil(photos.length / columns) }, (_, row): ReviewRow => {
      const inRow = photos.slice(row * columns, (row + 1) * columns);
      return { kind: "photos", key: `photo ${inRow[0]!.id}`, photos: inRow };
    }),
  ]);
}

const DAY_HEIGHT = 44;

export const rowSize = (row: ReviewRow, rowHeight: number) => (row.kind === "day" ? DAY_HEIGHT : rowHeight);

export const rowsHeight = (rows: ReviewRow[], rowHeight: number) =>
  rows.reduce((height, row) => height + rowSize(row, rowHeight), 0);

/** The row at the top of the view, and how far it has scrolled past. Null at the very top. */
export function rowAt(
  rows: ReviewRow[],
  rowHeight: number,
  offset: number,
): { row: ReviewRow; past: number } | null {
  if (offset <= 0) return null;
  let top = 0;
  for (const row of rows) {
    const size = rowSize(row, rowHeight);
    if (top + size > offset) return { row, past: offset - top };
    top += size;
  }
  return null;
}

/** Where the first photo of `held` is now that the rows are laid out differently. */
export function rowTopOf(rows: ReviewRow[], rowHeight: number, held: ReviewRow): number | null {
  const first = held.photos[0];
  const at = rows.findIndex(
    (row) => row.kind === held.kind && row.photos.some((photo) => photo.id === first?.id),
  );
  return at < 0 ? null : rowsHeight(rows.slice(0, at), rowHeight);
}

/** A date someone typed can be just a year or a month. */
function dayTitle(day: string): string {
  if (!day) return "No date";
  return day.length === 10 ? formatWeekday(`${day}T00:00`) : formatDate(day);
}
