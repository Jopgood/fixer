import { describe, expect, it } from "vitest";

import type { FolderPhoto } from "@/lib/api/sources";
import {
  choose,
  groupByDay,
  groupByMonth,
  isCard,
  isChosen,
  isInRange,
  leaveOut,
  leftOutOf,
  unticked,
} from "@/lib/folder-photos";

const photo = (path: string, takenAt: string | null, status: FolderPhoto["status"] = "new"): FolderPhoto => ({
  path,
  takenAt,
  status,
});

describe("isInRange", () => {
  const taken = "2026-12-26T18:30:12";

  it("includes both ends whole", () => {
    expect(isInRange(taken, "", "")).toBe(true);
    expect(isInRange(taken, "2026-12-26", "2026-12-26")).toBe(true);
    expect(isInRange(taken, "2026-12-26T18:30", "2026-12-26T18:30")).toBe(true);
    expect(isInRange(taken, "2026", "2026-12")).toBe(true);
  });

  it("leaves out what's outside, and photos with no date", () => {
    expect(isInRange(taken, "2026-12-27", "")).toBe(false);
    expect(isInRange(taken, "", "2026-12-26T18:29")).toBe(false);
    expect(isInRange(null, "", "")).toBe(true);
    expect(isInRange(null, "2026", "")).toBe(false);
  });
});

describe("grouping", () => {
  const photos = [
    photo("a", "2025-11-30T09:00:00"),
    photo("b", null),
    photo("c", "2025-12-27T08:00:00"),
    photo("d", "2025-12-27T10:00:00"),
  ];

  it("puts the newest first and no date last", () => {
    const days = groupByDay(photos);
    expect(days.map(({ key }) => key)).toEqual(["2025-12-27", "2025-11-30", ""]);
    expect(days[0]?.photos.map(({ path }) => path)).toEqual(["d", "c"]);
    expect(days[2]?.title).toBe("No date");
  });

  it("names months", () => {
    expect(groupByMonth(photos).map(({ title }) => title)).toEqual([
      "December 2025",
      "November 2025",
      "No date",
    ]);
  });
});

describe("choosing", () => {
  const fresh = photo("new", null);
  const deleted = photo("deleted", null, "deletedForGood");
  const held = photo("held", null, "inVault");
  const all = [fresh, deleted, held];
  const chosen = (changed: ReadonlySet<string>) => all.filter((p) => isChosen(p, changed)).map((p) => p.path);

  it("starts with the new photos", () => {
    expect(chosen(new Set())).toEqual(["new"]);
  });

  it("ticks and unticks together, never one that's in the vault", () => {
    const every = choose(new Set(), all, true);
    expect(chosen(every)).toEqual(["new", "deleted"]);
    expect(chosen(choose(every, all, false))).toEqual([]);
    expect(chosen(choose(choose(every, all, false), [fresh], true))).toEqual(["new"]);
  });
});

it("leaves out only what the source would have brought in", () => {
  const early = photo("early", "2026-01-01T10:00:00");
  const unticked = photo("unticked", "2026-05-01T10:00:00");
  const taken = photo("taken", "2026-05-02T10:00:00");
  const undated = photo("undated", null);
  const held = photo("held", "2026-05-03T10:00:00", "inVault");
  const photos = [early, unticked, taken, undated, held];

  expect(leftOutOf(photos, [taken], "2026-05").map(({ path }) => path)).toEqual(["unticked"]);
  expect(leftOutOf(photos, [taken], "").map(({ path }) => path)).toEqual(["early", "unticked", "undated"]);
});

it("tells a card from a folder", () => {
  expect(isCard("/Volumes/EOS_DIGITAL")).toBe(true);
  expect(isCard("/Volumes/Backup/Photos")).toBe(false);
  expect(isCard("/Users/me/Pictures")).toBe(false);
});

it("a source remembers what was unticked until it's ticked again", () => {
  const photo = (path: string, takenAt: string | null) => ({ path, takenAt, status: "new" as const });
  const [a, b] = [photo("a.jpg", "2026-05-01T10:00:00"), photo("b.jpg", null)];
  const left = leaveOut(leaveOut([], [a], false), [a, b], false);
  expect(left).toEqual([
    { path: "a.jpg", takenAt: a.takenAt },
    { path: "b.jpg", takenAt: null },
  ]);
  // A camera can use a name again for another photo.
  const again = photo("a.jpg", "2027-01-01T10:00:00");
  expect([...unticked([again, b], left)]).toEqual(["b.jpg"]);
  const both = leaveOut(left, [again], false);
  expect([...unticked([a], both)]).toEqual(["a.jpg"]);
  expect([...unticked([again], both)]).toEqual(["a.jpg"]);
  expect(leaveOut(left, [b], true)).toEqual([{ path: "a.jpg", takenAt: a.takenAt }]);
  // It couldn't be read when it was unticked.
  const readNow = photo("b.jpg", "2026-05-02T10:00:00");
  expect([...unticked([readNow], left)]).toEqual(["b.jpg"]);
  expect(leaveOut(left, [readNow], true)).toEqual([{ path: "a.jpg", takenAt: a.takenAt }]);
});
