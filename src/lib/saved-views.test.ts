import { describe, expect, it } from "vitest";

import {
  isNarrowed,
  narrowingOf,
  sameNarrowing,
  savedViewCount,
  savedViewSchema,
  searchOf,
} from "@/lib/saved-views";
import { makeAsset } from "@/test/fixtures";

const unsorted = narrowingOf({ filter: [{ property: "collection", values: [""] }] });

describe("saved views", () => {
  it("opens with what it was saved from", () => {
    const search = { quick: "film", filter: unsorted.filter, q: "stock:portra" } as const;
    expect(searchOf(narrowingOf(search))).toEqual(search);
    expect(searchOf(narrowingOf({}))).toEqual({});
  });

  it("knows when its filters have been changed", () => {
    const flipped = narrowingOf({ filter: [{ property: "collection", values: [""], not: true }] });
    expect(sameNarrowing(unsorted, flipped)).toBe(false);
    expect(sameNarrowing(unsorted, { ...unsorted, search: "sea" })).toBe(false);
    expect(
      sameNarrowing(unsorted, {
        ...unsorted,
        filter: [{ values: [""], property: "collection", not: false }],
      }),
    ).toBe(true);
  });

  it("has something to save once anything narrows", () => {
    expect(isNarrowed(narrowingOf({ q: " " }))).toBe(false);
    expect(isNarrowed(narrowingOf({ quick: "film" }))).toBe(true);
    expect(isNarrowed(unsorted)).toBe(true);
  });

  it("counts its photos, except for search words", () => {
    const assets = [makeAsset({ id: 1 }), makeAsset({ id: 2, collections: ["c1"] })];
    expect(savedViewCount(assets, unsorted)).toBe(1);
    expect(savedViewCount(assets, { ...unsorted, search: "red door" })).toBeUndefined();
  });

  it("reads a file with filters it doesn't know", () => {
    const view = {
      id: "v1",
      name: "Old",
      quick: "gone",
      filter: [{ property: "gone", values: ["x"] }],
      search: "",
    };
    expect(savedViewSchema.parse(view)).toEqual({ ...view, quick: null, filter: [] });
  });

  it("matches the URL it opens, however its file was written", () => {
    const view = savedViewSchema.parse({
      id: "v1",
      name: "Sea",
      quick: null,
      filter: [{ property: "tag", values: ["Sea"], not: false }],
      search: " sea ",
    });
    expect(sameNarrowing(view, narrowingOf(searchOf(view)))).toBe(true);
  });
});
