import { describe, expect, it } from "vitest";

import {
  decisionOf,
  firstWaiting,
  leftToDecide,
  nearestShown,
  matchingReview,
  nextUndecided,
  progressText,
  reviewRows,
  reviewsOf,
  rowAt,
  rowTopOf,
  startedText,
  stepBack,
  stepFor,
  tickedInRange,
  tickedTogether,
  undecidedText,
} from "@/lib/review";
import type { Asset } from "@/lib/api/assets";
import { makeAsset } from "@/test/fixtures";

const STARTED = "2026-12-26T09:00:00Z";
const LATER = "2026-12-26T10:00:00Z";

const waiting = (id: number, overrides = {}) => makeAsset({ id, ...overrides });
const kept = (id: number, overrides = {}) =>
  waiting(id, { review: "reviewed", reviewedAt: LATER, ...overrides });
const skipped = (id: number) => waiting(id, { review: "skipped", reviewedAt: LATER });
const removed = (id: number) => waiting(id, { deletedAt: LATER });
const decide = (photo: Asset) => decisionOf(photo, STARTED);

const open = (ids: number[], overrides = {}) => ({
  id: "a",
  name: "Cornwall 2021",
  startedAt: STARTED,
  startedFrom: "Cornwall 2021",
  backTo: "/photos",
  ids,
  ...overrides,
});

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
    expect(decide(kept(1, { deletedAt: LATER }))).toBe("removed");
  });

  it("takes a value it doesn't know as already decided", () => {
    expect(decide(kept(1, { review: "later" }))).toBe("kept");
  });

  it("asks again about a photo decided before this review started", () => {
    expect(decide(kept(1, { reviewedAt: "2026-12-25T10:00:00Z" }))).toBe("waiting");
  });

  it("counts a decision made in the second the review started", () => {
    expect(decide(kept(1, { reviewedAt: STARTED }))).toBe("kept");
  });
});

describe("reviewsOf", () => {
  it("orders photos by when they were taken, then by name, undated last", () => {
    const assets = [
      waiting(1, { shotDate: null }),
      waiting(10, { shotDate: "2026-12-26T10:00:00" }),
      waiting(9, { shotDate: "2026-12-26T10:00:00" }),
      waiting(4, { shotDate: "2026-12-25T10:00:00" }),
      waiting(5),
    ];
    const [review] = reviewsOf(assets, [open([1, 4, 9, 10])]);
    expect(review?.photos.map((photo) => photo.id)).toEqual([4, 9, 10, 1]);
  });

  it("leaves out photos that are gone", () => {
    expect(reviewsOf([waiting(1)], [open([1, 2])])[0]?.photos).toHaveLength(1);
  });

  it("gives the same reviews for the same lists", () => {
    const assets = [waiting(1)];
    const reviews = [open([1])];
    expect(reviewsOf(assets, reviews)).toBe(reviewsOf(assets, reviews));
  });

  it("tells one import of a source from the next", () => {
    const [review] = reviewsOf([], [open([], { name: "EOS R6 card", startedFrom: "" })]);
    expect(review?.name).toMatch(/^EOS R6 card, 26 December/);
  });
});

describe("matchingReview", () => {
  const assets = [waiting(1), kept(2), removed(3)];
  const reviews = reviewsOf(assets, [open([1, 2, 3])]);

  it("finds the review of the same photos, those it removed aside", () => {
    expect(matchingReview(reviews, [assets[1]!, assets[0]!])).toBe(reviews[0]);
  });

  it("wants all of them, and no others", () => {
    expect(matchingReview(reviews, [assets[0]!])).toBeUndefined();
    expect(matchingReview(reviews, [assets[0]!, assets[1]!, waiting(4)])).toBeUndefined();
    expect(matchingReview(reviewsOf([removed(3)], [open([3])]), [])).toBeUndefined();
  });
});

describe("what a review says about itself", () => {
  const counts = { kept: 0, removed: 0, skipped: 0, waiting: 0 };

  it("says how much is left", () => {
    expect(progressText({ ...counts, waiting: 7, skipped: 2 })).toBe("7 to decide");
    expect(progressText({ ...counts, skipped: 2 })).toBe("2 skipped");
    expect(progressText({ ...counts, kept: 2 })).toBe("All decided");
  });

  it("says what finishing would leave", () => {
    expect(undecidedText({ ...counts, waiting: 7, skipped: 2 })).toBe(
      "7 photos aren't decided yet and 2 are skipped. They stay in your library.",
    );
    expect(undecidedText({ ...counts, waiting: 1 })).toBe(
      "1 photo isn't decided yet. It stays in your library.",
    );
    expect(undecidedText({ ...counts, skipped: 3 })).toBe("3 photos are skipped. They stay in your library.");
  });

  it("says when and where it was started", () => {
    const now = new Date("2026-12-26T12:00:00Z");
    const [own, imported] = reviewsOf([waiting(1)], [open([1]), open([1], { startedFrom: "" })]);
    expect(startedText(own!, now)).toBe("1 photo. Started today from Cornwall 2021");
    expect(startedText(imported!, new Date("2026-12-29T12:00:00Z"))).toBe("1 photo. Imported on 26 December");
  });
});

describe("moving through a review", () => {
  const photos = [skipped(1), waiting(2), kept(3), waiting(4)];

  it("passes over photos already decided", () => {
    expect(nextUndecided(photos, 2, decide)?.id).toBe(4);
    expect(nextUndecided(photos, 4, decide)).toBeUndefined();
  });

  it("picks up at the first photo not looked at yet, not at a skipped one", () => {
    expect(firstWaiting(photos, decide)?.id).toBe(2);
  });
});

describe("tickedTogether", () => {
  const keptOne = kept(1);
  const skippedOne = skipped(2);
  const left = waiting(3);

  it("ticks those to decide, then those skipped, then whatever is there", () => {
    expect(tickedTogether([keptOne, skippedOne, left], decide)).toEqual([left]);
    expect(tickedTogether([keptOne, skippedOne], decide)).toEqual([skippedOne]);
    expect(tickedTogether([keptOne], decide)).toEqual([keptOne]);
  });

  it("leaves nothing to decide once all are kept or removed", () => {
    expect(leftToDecide([keptOne], decide)).toEqual([]);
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
  const gone = removed(1);

  it("leaves out removed photos, unless that's all there is", () => {
    expect(tickedInRange([gone, kept(2), waiting(3)], decide).map(({ id }) => id)).toEqual([2, 3]);
    expect(tickedInRange([gone], decide)).toEqual([gone]);
  });
});

const undecided = (id: number) => ({ id, review: null, reviewedAt: null });

describe("stepBack", () => {
  const earlier = "2026-12-20T09:00:00Z";

  it("goes back to each photo's decision, keeping one made before this review", () => {
    const photos = [kept(1, { reviewedAt: earlier }), skipped(2), waiting(3), kept(4)];
    expect(stepBack(photos, decide, new Map())).toEqual([
      {
        ids: [1, 3],
        decision: "waiting",
        before: [{ id: 1, review: "reviewed", reviewedAt: earlier }, undecided(3)],
      },
      { ids: [2], decision: "skipped" },
      { ids: [4], decision: "kept" },
    ]);
  });

  it("knows the one before while an undo is still being saved", () => {
    const before = [{ id: 1, review: "reviewed", reviewedAt: earlier }];
    const undo = { ids: [1], decision: "waiting" as const, before };
    expect(stepBack([kept(1)], () => "waiting", new Map([[1, undo]]))).toEqual([undo]);
  });
});

describe("stepFor", () => {
  it("takes back only the photos that were saved", () => {
    const step = [
      { ids: [1, 2, 3], decision: "waiting" as const, before: [1, 2, 3].map(undecided) },
      { ids: [4], decision: "skipped" as const },
    ];
    expect(stepFor(step, new Set([1, 2]))).toEqual([
      { ids: [1, 2], decision: "waiting", before: [1, 2].map(undecided) },
    ]);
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
