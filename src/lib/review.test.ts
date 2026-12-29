import { describe, expect, it } from "vitest";

import {
  decisionOf,
  firstWaiting,
  isUndecided,
  leftToDecide,
  nearestShown,
  nextUndecided,
  reviewBatches,
  reviewRows,
  rowAt,
  rowTopOf,
  stepFor,
  tickedInRange,
  tickedTogether,
} from "@/lib/review";
import { makeAsset } from "@/test/fixtures";

const waiting = (id: number, overrides = {}) => makeAsset({ id, review: "waiting", ...overrides });

describe("nearestShown", () => {
  const photos = [1, 2, 3, 4].map((id) => waiting(id));
  const without = (...ids: number[]) => photos.filter((photo) => !ids.includes(photo.id));

  it("stays on a photo that's still there", () => {
    expect(nearestShown(photos, photos, 2)?.id).toBe(2);
  });

  it("goes to the next one left, or back at the end", () => {
    expect(nearestShown(photos, without(2, 3), 2)?.id).toBe(4);
    expect(nearestShown(photos, without(4), 4)?.id).toBe(3);
  });

  it("has nowhere to go once nothing's left", () => {
    expect(nearestShown(photos, [], 2)).toBeUndefined();
  });
});

describe("decisionOf", () => {
  it("counts a deleted photo as removed, whatever its review says", () => {
    expect(decisionOf(waiting(1, { deletedAt: "2026-12-26T10:00:00Z" }))).toBe("removed");
  });

  it("takes a value it doesn't know as already decided", () => {
    expect(decisionOf(waiting(1, { review: "later" }))).toBe("kept");
  });

  it("asks nothing of a photo that was never put up for review", () => {
    expect(isUndecided(makeAsset())).toBe(false);
  });
});

describe("reviewBatches", () => {
  it("groups by import, newest first, and leaves out photos not up for review", () => {
    const batches = reviewBatches([
      waiting(1, { importedAt: "2026-12-01T09:00:00Z" }),
      waiting(2, { importedAt: "2026-12-26T09:00:00Z" }),
      waiting(3, { importedAt: "2026-12-26T09:00:00Z", review: "skipped" }),
      waiting(4, { importedAt: "2026-12-26T09:00:00Z", review: "reviewed" }),
      makeAsset({ id: 5, importedAt: "2026-12-26T09:00:00Z" }),
    ]);
    expect(batches.map((batch) => batch.photos.map((photo) => photo.id))).toEqual([[2, 3, 4], [1]]);
    expect(batches[0]?.counts).toEqual({ waiting: 1, skipped: 1, kept: 1, removed: 0 });
  });

  it("names a batch after its folder, without the date", () => {
    expect(reviewBatches([waiting(1)])[0]?.name).toBe("Press night");
  });

  it("names an import with subfolders after its own folder", () => {
    const [batch] = reviewBatches([waiting(1, { path: "2026/2026-12-29 DCIM/100MSDCF/DSC_1.ARW" })]);
    expect(batch?.name).toBe("DCIM");
  });

  it("orders photos by when they were taken, then by name, undated last", () => {
    const [batch] = reviewBatches([
      waiting(1, { shotDate: null }),
      waiting(10, { shotDate: "2026-12-26T10:00:00" }),
      waiting(9, { shotDate: "2026-12-26T10:00:00" }),
      waiting(4, { shotDate: "2026-12-25T10:00:00" }),
    ]);
    expect(batch?.photos.map((photo) => photo.id)).toEqual([4, 9, 10, 1]);
  });
});

describe("moving through a batch", () => {
  const photos = [
    waiting(1, { review: "skipped" }),
    waiting(2),
    waiting(3, { review: "reviewed" }),
    waiting(4),
  ];

  it("passes over photos already decided", () => {
    expect(nextUndecided(photos, 2, decisionOf)?.id).toBe(4);
    expect(nextUndecided(photos, 4, decisionOf)).toBeUndefined();
  });

  it("picks up at the first photo not looked at yet, not at a skipped one", () => {
    expect(firstWaiting(photos, decisionOf)?.id).toBe(2);
  });
});

describe("tickedTogether", () => {
  const kept = waiting(1, { review: "reviewed" });
  const skipped = waiting(2, { review: "skipped" });
  const undecided = waiting(3);

  it("ticks those to decide, then those skipped, then whatever is there", () => {
    expect(tickedTogether([kept, skipped, undecided], decisionOf)).toEqual([undecided]);
    expect(tickedTogether([kept, skipped], decisionOf)).toEqual([skipped]);
    expect(tickedTogether([kept], decisionOf)).toEqual([kept]);
  });

  it("leaves nothing to decide once all are kept or removed", () => {
    expect(leftToDecide([kept], decisionOf)).toEqual([]);
  });
});

describe("reviewRows", () => {
  it("gives each day a heading and its own rows", () => {
    const rows = reviewRows(
      [
        waiting(1, { shotDate: "2026-12-26T09:00:00" }),
        waiting(2, { shotDate: "2026-12-26T10:00:00" }),
        waiting(3, { shotDate: "2026-12-26T11:00:00" }),
        waiting(4, { shotDate: "2026-12-27T09:00:00" }),
      ],
      2,
    );
    expect(rows.map((row) => [row.kind, row.photos.map((photo) => photo.id)])).toEqual([
      ["day", [1, 2, 3]],
      ["photos", [1, 2]],
      ["photos", [3]],
      ["day", [4]],
      ["photos", [4]],
    ]);
  });

  it("names days known only in part, or not at all", () => {
    const rows = reviewRows([waiting(1, { shotDate: "2026" }), waiting(2, { shotDate: null })], 4);
    expect(rows.flatMap((row) => (row.kind === "day" ? row.title : []))).toEqual(["2026", "No date"]);
  });
});

describe("tickedInRange", () => {
  const removed = waiting(1, { deletedAt: "2026-12-26T10:00:00Z" });
  const kept = waiting(2, { review: "reviewed" });

  it("leaves out removed photos, unless that's all there is", () => {
    expect(tickedInRange([removed, kept, waiting(3)], decisionOf).map(({ id }) => id)).toEqual([2, 3]);
    expect(tickedInRange([removed], decisionOf)).toEqual([removed]);
  });
});

describe("stepFor", () => {
  it("takes back only the photos that were saved", () => {
    const step = [
      { ids: [1, 2, 3], decision: "waiting" as const },
      { ids: [4], decision: "skipped" as const },
    ];
    expect(stepFor(step, new Set([1, 2]))).toEqual([{ ids: [1, 2], decision: "waiting" }]);
    expect(stepFor(step, new Set())).toEqual([]);
  });
});

describe("holding the grid's place", () => {
  const photos = Array.from({ length: 12 }, (_, i) => waiting(i + 1, { shotDate: "2026-12-24T10:00" }));
  const wide = reviewRows(photos, 4);
  const narrow = reviewRows(photos, 3);

  it("finds the row its first photo is in now", () => {
    const at = rowAt(wide, 100, 44 + 100 + 30);
    expect(at).toMatchObject({ past: 30, row: { photos: [{ id: 5 }, {}, {}, {}] } });
    expect(rowTopOf(narrow, 120, at!.row)).toBe(44 + 120);
  });

  it("holds nothing at the very top, or for a photo that's gone", () => {
    expect(rowAt(wide, 100, 0)).toBeNull();
    expect(rowTopOf(reviewRows(photos.slice(0, 2), 3), 120, wide[2]!)).toBeNull();
  });
});
