import type { Asset, ReviewDecision } from "@/lib/api/assets";
import { formatDayAndTime } from "@/lib/format";

/** The photos one import put up for review. */
export type ReviewBatch = {
  importedAt: string;
  /** The import's folder, without its date. */
  name: string;
  /** Oldest first, decided or not. */
  photos: Asset[];
  counts: Record<ReviewDecision, number>;
};

/** A photo deleted anywhere in Fixer counts as removed. */
export function decisionOf({ deletedAt, review }: Asset): ReviewDecision {
  if (deletedAt) return "removed";
  return review === "waiting" || review === "skipped" ? review : "kept";
}

/** Waiting, or skipped to come back to. */
export function isUndecided(asset: Asset): boolean {
  const decision = decisionOf(asset);
  return decision === "waiting" || decision === "skipped";
}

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
export function nextUndecided(photos: Asset[], id: number): Asset | undefined {
  return photos.slice(photos.findIndex((photo) => photo.id === id) + 1).find(isUndecided);
}

/** Where a review starts or picks up again. */
export const firstWaiting = (photos: Asset[]) => photos.find((photo) => decisionOf(photo) === "waiting");
