import type { Asset, Before, Decide, ReviewDecision } from "@/lib/api/assets";
import type { OpenReview } from "@/lib/api/reviews";
import { formatDate, formatDay, formatDayOfYear, formatWeekday, pluralize } from "@/lib/format";

export type Review = OpenReview & {
  /** Oldest first, decided or not. */
  photos: Asset[];
};

export type DecisionCounts = Record<ReviewDecision, number>;

export const DECISION_LABELS: Record<ReviewDecision, string> = {
  kept: "Kept",
  removed: "Removed",
  skipped: "Skipped",
  waiting: "",
};

/**
 * What a review that started then has decided about a photo. A decision counts in every review open at
 * the time, and a photo deleted anywhere in Fixer counts as removed.
 */
export function decisionOf({ deletedAt, review, reviewedAt }: Asset, startedAt: string): ReviewDecision {
  if (deletedAt) return "removed";
  if (!review || !reviewedAt || reviewedAt < startedAt) return "waiting";
  return review === "skipped" ? "skipped" : "kept";
}

/** Waiting, or skipped to come back to. */
const isOpen = (decision: ReviewDecision) => decision === "waiting" || decision === "skipped";

/** What a review has decided about a photo, with or without decisions still being saved. */
type Decided = (photo: Asset) => ReviewDecision;

export function countDecisions(photos: Asset[], decide: Decided): DecisionCounts {
  const counts: DecisionCounts = { kept: 0, removed: 0, skipped: 0, waiting: 0 };
  for (const photo of photos) counts[decide(photo)] += 1;
  return counts;
}

export const undecidedIn = ({ waiting, skipped }: DecisionCounts) => waiting + skipped;

export const reviewedPercent = ({ kept, removed, skipped, waiting }: DecisionCounts) => {
  const all = kept + removed + skipped + waiting;
  return all === 0 ? 100 : (100 * (all - waiting)) / all;
};

/** An import can put its photos up for review by itself. */
export const isFromImport = ({ startedFrom }: OpenReview) => startedFrom === "";

const byName = new Intl.Collator(undefined, { numeric: true });

/** With no date, last. */
function byDateTaken(a: Asset, b: Asset): number {
  if (a.shotDate === b.shotDate) return byName.compare(a.originalFilename, b.originalFilename);
  if (!a.shotDate || !b.shotDate) return a.shotDate ? -1 : 1;
  return a.shotDate < b.shotDate ? -1 : 1;
}

const joined = new WeakMap<Asset[], WeakMap<OpenReview[], Review[]>>();

/** The open reviews with their photos. Worked out once for each pair of lists. */
export function reviewsOf(assets: Asset[], open: OpenReview[]): Review[] {
  const known = joined.get(assets) ?? new WeakMap<OpenReview[], Review[]>();
  joined.set(assets, known);
  const reviews = known.get(open) ?? withPhotos(assets, open);
  known.set(open, reviews);
  return reviews;
}

function withPhotos(assets: Asset[], open: OpenReview[]): Review[] {
  if (open.length === 0) return [];
  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  return open.map((review) => ({
    ...review,
    // A source is imported from again and again.
    name: isFromImport(review) ? `${review.name}, ${formatDayOfYear(review.startedAt)}` : review.name,
    photos: review.ids.flatMap((id) => byId.get(id) ?? []).sort(byDateTaken),
  }));
}

/** The open review of exactly these photos, leaving aside those it has removed. */
export function matchingReview(reviews: Review[], photos: Asset[]): Review | undefined {
  if (photos.length === 0) return undefined;
  const ids = new Set(photos.map((photo) => photo.id));
  return reviews.find((review) => {
    const left = review.photos.filter((photo) => !photo.deletedAt);
    return left.length === ids.size && left.every((photo) => ids.has(photo.id));
  });
}

/** `22 to decide`, `3 skipped`, `All decided`. */
export function progressText({ waiting, skipped }: DecisionCounts): string {
  if (waiting > 0) return `${waiting.toLocaleString()} to decide`;
  return skipped > 0 ? `${skipped.toLocaleString()} skipped` : "All decided";
}

/** `12 kept, 3 removed`. */
export function tallyText({ kept, removed, skipped }: DecisionCounts): string {
  const tally = `${kept.toLocaleString()} kept, ${removed.toLocaleString()} removed`;
  return skipped > 0 ? `${tally}, ${skipped.toLocaleString()} skipped` : tally;
}

/** What finishing leaves undecided. */
export function undecidedText({ waiting, skipped }: DecisionCounts): string {
  const skippedOnes = `${skipped.toLocaleString()} ${skipped === 1 ? "is" : "are"} skipped`;
  const left =
    waiting === 0
      ? `${pluralize(skipped, "photo")} ${skipped === 1 ? "is" : "are"} skipped`
      : `${pluralize(waiting, "photo")} ${waiting === 1 ? "isn't" : "aren't"} decided yet${skipped > 0 ? ` and ${skippedOnes}` : ""}`;
  return `${left}. ${waiting + skipped === 1 ? "It stays" : "They stay"} in your library.`;
}

/** `7 photos. Started today from Cornwall 2021`, `31 photos. Imported yesterday`. */
export function startedText(review: Review, now?: Date): string {
  const day = formatDay(review.startedAt, now).replace(/^(Today|Yesterday)$/, (word) => word.toLowerCase());
  const on = /^\d/.test(day) ? `on ${day}` : day;
  const how = isFromImport(review) ? `Imported ${on}` : `Started ${on} from ${review.startedFrom}`;
  return `${pluralize(review.photos.length, "photo")}. ${how}`;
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

/** The decisions that put these photos back as they are now. */
export function stepBack(photos: Asset[], decide: Decided, unsaved: ReadonlyMap<number, Decide>): Decide[] {
  /** Waiting here, a photo can still have a decision that another review counts. */
  const before = ({ id, review, reviewedAt }: Asset): Before => {
    const saving = unsaved.get(id);
    const back = saving?.decision === "waiting" && saving.before.find((photo) => photo.id === id);
    return back || { id, review, reviewedAt };
  };
  return [...new Set(photos.map(decide))].map((decision) => {
    const same = photos.filter((photo) => decide(photo) === decision);
    const ids = same.map((photo) => photo.id);
    return decision === "waiting" ? { ids, decision, before: same.map(before) } : { ids, decision };
  });
}

/** The part of a step that takes back only the photos in `ids`. */
export function stepFor(step: Decide[], ids: ReadonlySet<number>): Decide[] {
  return step
    .map((undoing): Decide => {
      const left = undoing.ids.filter((id) => ids.has(id));
      return undoing.decision === "waiting"
        ? { ...undoing, ids: left, before: undoing.before.filter(({ id }) => ids.has(id)) }
        : { ...undoing, ids: left };
    })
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
