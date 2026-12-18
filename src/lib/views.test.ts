import { describe, expect, it } from "vitest";

import { selectTab, selectViewAssets, suggestionGroups } from "@/lib/views";
import { makeAsset, makeSuggestion } from "@/test/fixtures";

const frame3 = makeAsset({ id: 1, rollId: "r1", frameNo: 3, tags: ["dusk"] });
const frame1 = makeAsset({
  id: 2,
  rollId: "r1",
  frameNo: 1,
  favorite: true,
  suggestions: [makeSuggestion("tag", "dusk"), makeSuggestion("caption", "Lobby")],
});
const digital = makeAsset({
  id: 3,
  collections: ["c1"],
  tags: ["Places|Boston"],
  suggestions: [makeSuggestion("tag", "dusk"), makeSuggestion("place", "Boston")],
});
const all = [frame3, frame1, digital];
const ids = (assets: { id: number }[]) => assets.map((asset) => asset.id);

describe("selectViewAssets", () => {
  it("shows a roll in frame order", () => {
    expect(ids(selectViewAssets(all, { kind: "roll", rollId: "r1" }))).toEqual([2, 1]);
  });

  it("splits digital, favourites and collections", () => {
    expect(ids(selectViewAssets(all, { kind: "digital" }))).toEqual([3]);
    expect(ids(selectViewAssets(all, { kind: "favourites" }))).toEqual([2]);
    expect(ids(selectViewAssets(all, { kind: "collection", collectionId: "c1" }))).toEqual([3]);
  });

  it("narrows the suggestions queue to one group", () => {
    expect(ids(selectViewAssets(all, { kind: "suggestions", group: null }))).toEqual([3, 2]);
    expect(ids(selectViewAssets(all, { kind: "suggestions", group: "place:Boston" }))).toEqual([3]);
  });
});

describe("selectTab", () => {
  it("filters favourites and untagged", () => {
    expect(ids(selectTab(all, "favourites"))).toEqual([2]);
    expect(ids(selectTab(all, "untagged"))).toEqual([2, 3]);
    expect(ids(selectTab(all, "all"))).toEqual([1, 2, 3]);
  });
});

describe("suggestionGroups", () => {
  it("groups tags and places, biggest first, and skips captions", () => {
    expect(suggestionGroups(all)).toEqual([
      { key: "tag:dusk", kind: "tag", value: "dusk", ids: [2, 3] },
      { key: "place:Boston", kind: "place", value: "Boston", ids: [3] },
    ]);
  });
});
