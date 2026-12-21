import { describe, expect, it } from "vitest";

import type { RollsById } from "@/lib/filters";
import { applySearch, parseQuery } from "@/lib/search";
import { makeAsset, makeRoll } from "@/test/fixtures";

const roll = makeRoll({ id: "r1", stock: "Kodak Portra 400", camera: "Nikon FM2" });
const rolls: RollsById = new Map([[roll.id, roll]]);

const door = makeAsset({
  id: 1,
  rollId: "r1",
  tags: ["door", "Places|US|Boston"],
  rating: 4,
  shotDate: "2026-08",
});
const street = makeAsset({ id: 2, rollId: "r1", caption: "A wet street at night", shotDate: "2026-09" });
const digital = makeAsset({ id: 3, camera: "Sony A7 IV", title: "Red door" });
const all = [door, street, digital];

const ids = (assets: { id: number }[]) => assets.map((asset) => asset.id);
const search = (q: string, scores?: Map<number, number>) =>
  ids(applySearch(all, parseQuery(q), rolls, scores));

describe("parseQuery", () => {
  it("splits tokens from words, with quotes for spaces", () => {
    expect(parseQuery(`stock:portra400 camera:"Nikon FM2" red door`)).toEqual({
      tokens: [
        { key: "stock", value: "portra400" },
        { key: "camera", value: "Nikon FM2" },
      ],
      words: "red door",
    });
  });

  it("keeps unknown keys as words and drops empty tokens", () => {
    expect(parseQuery("note:hi tag:")).toEqual({ tokens: [], words: "note:hi" });
  });
});

describe("applySearch", () => {
  it("matches tokens loosely", () => {
    expect(search("stock:portra400")).toEqual([1, 2]);
    expect(search("camera:sony")).toEqual([3]);
    expect(search("place:boston rating:3")).toEqual([1]);
    expect(search("from:2026-09")).toEqual([2]);
  });

  it("finds words in tags, captions and titles", () => {
    expect(search("door")).toEqual([1, 3]);
    expect(search("wet night")).toEqual([2]);
    expect(search("stock:portra door")).toEqual([1]);
  });

  it("adds photos smart search scores near the best, after the text matches", () => {
    const scores = new Map([
      [1, 0.21],
      [2, 0.3],
      [3, 0.27],
    ]);
    expect(search("door", scores)).toEqual([3, 1, 2]);
    expect(search("rain", scores)).toEqual([2, 3]);
  });
});
