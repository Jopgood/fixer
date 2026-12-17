import { describe, expect, it } from "vitest";

import { applyFilter, compactFilter, EMPTY_FILTER, filterOptions, type RollsById } from "@/lib/filters";
import { makeAsset, makeRoll } from "@/test/fixtures";

const roll = makeRoll({ id: "r1", stock: "Kodak Portra 400", camera: "Nikon FM2" });
const rolls: RollsById = new Map([[roll.id, roll]]);

const frame = makeAsset({ id: 1, rollId: "r1", shotDate: "2026-08", tags: ["Places|Boston"], rating: 4 });
const override = makeAsset({ id: 2, rollId: "r1", setCamera: "Leica M6", shotDate: "2026-09-02" });
const digital = makeAsset({ id: 3, camera: "Sony A7 IV", shotDate: "2025-12-31", collections: ["c1"] });
const all = [frame, override, digital];

const ids = (assets: { id: number }[]) => assets.map((asset) => asset.id);

describe("applyFilter", () => {
  it("lets everything through when empty", () => {
    expect(ids(applyFilter(all, EMPTY_FILTER, rolls))).toEqual([1, 2, 3]);
  });

  it("takes stock and camera from the roll unless the frame says otherwise", () => {
    expect(ids(applyFilter(all, { ...EMPTY_FILTER, stock: "Kodak Portra 400" }, rolls))).toEqual([1, 2]);
    expect(ids(applyFilter(all, { ...EMPTY_FILTER, camera: "Nikon FM2" }, rolls))).toEqual([1]);
    expect(ids(applyFilter(all, { ...EMPTY_FILTER, camera: "Leica M6" }, rolls))).toEqual([2]);
    expect(ids(applyFilter(all, { ...EMPTY_FILTER, camera: "Sony A7 IV" }, rolls))).toEqual([3]);
  });

  it("matches parent tags, collections and a minimum rating", () => {
    expect(ids(applyFilter(all, { ...EMPTY_FILTER, tag: "Places" }, rolls))).toEqual([1]);
    expect(ids(applyFilter(all, { ...EMPTY_FILTER, collection: "c1" }, rolls))).toEqual([3]);
    expect(ids(applyFilter(all, { ...EMPTY_FILTER, rating: 3 }, rolls))).toEqual([1]);
  });

  it("compares partial dates by the precision each side has", () => {
    expect(ids(applyFilter(all, { ...EMPTY_FILTER, from: "2026" }, rolls))).toEqual([1, 2]);
    // A date vaguer than the filter (`2026-08` against the 15th) doesn't count as inside it.
    expect(ids(applyFilter(all, { ...EMPTY_FILTER, from: "2026-08-15" }, rolls))).toEqual([2]);
    expect(ids(applyFilter(all, { ...EMPTY_FILTER, to: "2026-08" }, rolls))).toEqual([1, 3]);
    expect(ids(applyFilter(all, { ...EMPTY_FILTER, from: "2026-09", to: "2026-09" }, rolls))).toEqual([2]);
  });

  it("leaves out photos with no date once a date is set", () => {
    const undated = makeAsset({ id: 4 });
    expect(ids(applyFilter([undated], { ...EMPTY_FILTER, from: "2020" }, rolls))).toEqual([]);
  });
});

describe("filterOptions", () => {
  it("offers only what the photos have, with tag parents", () => {
    expect(filterOptions(all, rolls)).toEqual({
      stocks: ["Kodak Portra 400"],
      cameras: ["Leica M6", "Nikon FM2", "Sony A7 IV"],
      tags: ["Places", "Places|Boston"],
    });
  });
});

describe("compactFilter", () => {
  it("keeps only what narrows the photos", () => {
    expect(compactFilter({ ...EMPTY_FILTER, tag: "dusk", rating: 3 })).toEqual({ tag: "dusk", rating: 3 });
    expect(compactFilter(EMPTY_FILTER)).toEqual({});
  });
});
