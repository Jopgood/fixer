import { describe, expect, it } from "vitest";

import { selectViewAssets, suggestionGroups } from "@/lib/views";
import { makeAsset, makeSuggestion } from "@/test/fixtures";

const plain = makeAsset({ id: 1, path: "2026/b/1.jpg", tags: ["dusk"] });
const lobby = makeAsset({
  id: 2,
  path: "2026/b/2.jpg",
  favorite: true,
  suggestions: [makeSuggestion("tag", "dusk"), makeSuggestion("caption", "Lobby")],
});
const boston = makeAsset({
  id: 3,
  path: "2026/a/3.jpg",
  collections: ["c1"],
  tags: ["Places|Boston"],
  suggestions: [makeSuggestion("tag", "dusk"), makeSuggestion("place", "Boston")],
});
const all = [plain, lobby, boston];
const ids = (assets: { id: number }[]) => assets.map((asset) => asset.id);

describe("selectViewAssets", () => {
  it("picks out favourites and collections", () => {
    expect(ids(selectViewAssets(all, { kind: "favourites" }))).toEqual([2]);
    expect(ids(selectViewAssets(all, { kind: "collection", collectionId: "c1" }))).toEqual([3]);
  });

  it("keeps each folder's suggestions together, in library order", () => {
    const waiting = ["2026/b/1.jpg", "2026/a/1.jpg", "2026/b/2.jpg", "2026/a/2.jpg"].map((path, id) =>
      makeAsset({ id, path, suggestions: [makeSuggestion("tag", "dusk")] }),
    );
    expect(ids(selectViewAssets(waiting, { kind: "suggestions", group: null }))).toEqual([1, 3, 0, 2]);
  });

  it("narrows the suggestions queue to one group", () => {
    expect(ids(selectViewAssets(all, { kind: "suggestions", group: null }))).toEqual([3, 2]);
    expect(ids(selectViewAssets(all, { kind: "suggestions", group: "place:Boston" }))).toEqual([3]);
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
