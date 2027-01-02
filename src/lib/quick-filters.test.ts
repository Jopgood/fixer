import { describe, expect, it } from "vitest";

import { applyQuickFilter, QUICK_FILTER_IDS, usefulQuickFilters } from "@/lib/quick-filters";
import { makeAsset, makeSuggestion } from "@/test/fixtures";

const film = makeAsset({
  id: 1,
  stock: "Kodak Portra 400",
  tags: ["dusk"],
  rating: 4,
  collections: ["walk"],
});
const favourite = makeAsset({
  id: 2,
  stock: "Kodak Portra 400",
  favorite: true,
  suggestions: [makeSuggestion("tag", "x")],
});
const place = makeAsset({ id: 3, tags: ["Places|Boston"] });
const all = [film, favourite, place];
const ids = (assets: { id: number }[]) => assets.map((asset) => asset.id);

describe("applyQuickFilter", () => {
  it("lets everything through with none on", () => {
    expect(ids(applyQuickFilter(all, undefined))).toEqual([1, 2, 3]);
  });

  it("counts a photo with only a place as untagged", () => {
    expect(ids(applyQuickFilter(all, "untagged"))).toEqual([2, 3]);
  });

  it("finds the photos in no collection", () => {
    expect(ids(applyQuickFilter(all, "no-collection"))).toEqual([2, 3]);
  });

  it("counts a photo with a film stock as film", () => {
    expect(ids(applyQuickFilter(all, "film"))).toEqual([1, 2]);
  });
});

describe("usefulQuickFilters", () => {
  it("drops filters that match nothing or everything", () => {
    expect(usefulQuickFilters(QUICK_FILTER_IDS, all, undefined)).toEqual([
      "favourites",
      "untagged",
      "no-collection",
      "film",
      "top-rated",
      "tags",
    ]);
    expect(usefulQuickFilters(["film", "favourites"], [film], undefined)).toEqual([]);
  });

  it("keeps the one that is on, so it can be turned off", () => {
    expect(usefulQuickFilters(["favourites"], [film], "favourites")).toEqual(["favourites"]);
  });
});
