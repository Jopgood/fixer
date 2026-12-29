import { describe, expect, it } from "vitest";

import { sharpestOf, similarGroups } from "@/lib/similar";
import { makeAsset } from "@/test/fixtures";

const photos = [1, 2, 3, 4, 5, 6].map((id) => makeAsset({ id }));
const idsIn = (groups: ReturnType<typeof similarGroups>) =>
  groups.map(({ photos, alone }) => [alone, photos.map((photo) => photo.id)]);

describe("similarGroups", () => {
  it("puts photos like none of the others together at the end", () => {
    const groups = similarGroups(photos, [
      [1, 3],
      [4, 5],
    ]);
    expect(idsIn(groups)).toEqual([
      [false, [1, 3]],
      [false, [4, 5]],
      [true, [2, 6]],
    ]);
  });

  it("has no last group when every photo is like another", () => {
    expect(idsIn(similarGroups(photos.slice(0, 2), [[1, 2]]))).toEqual([[false, [1, 2]]]);
  });

  it("leaves out decided photos, and the last of a group is on its own", () => {
    const groups = similarGroups(photos.slice(2), [
      [1, 3],
      [2, 4, 5],
    ]);
    expect(idsIn(groups)).toEqual([
      [false, [4, 5]],
      [true, [3, 6]],
    ]);
  });

  it("is empty with no photos", () => {
    expect(similarGroups([], [[1, 2]])).toEqual([]);
  });
});

describe("sharpestOf", () => {
  it("picks the highest score, and none among photos that aren't alike", () => {
    const scores = { 1: 0.2, 2: 0.9, 3: 0.5 };
    const three = photos.slice(0, 3);
    expect(sharpestOf({ photos: three, alone: false }, scores)?.id).toBe(2);
    expect(sharpestOf({ photos: three, alone: true }, scores)).toBeUndefined();
  });
});
