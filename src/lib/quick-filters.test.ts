import { describe, expect, it } from "vitest";

import { applyQuickFilter, QUICK_FILTER_IDS, usefulQuickFilters } from "@/lib/quick-filters";
import { makeAsset, makeSuggestion } from "@/test/fixtures";

const film = makeAsset({ id: 1, rollId: "r1", tags: ["dusk"], rating: 4 });
const favourite = makeAsset({
  id: 2,
  rollId: "r1",
  favorite: true,
  suggestions: [makeSuggestion("tag", "x")],
});
const digital = makeAsset({ id: 3, tags: ["Places|Boston"] });
const all = [film, favourite, digital];
const ids = (assets: { id: number }[]) => assets.map((asset) => asset.id);

describe("applyQuickFilter", () => {
  it("lets everything through with none on", () => {
    expect(ids(applyQuickFilter(all, undefined))).toEqual([1, 2, 3]);
  });

  it("counts a photo with only a place as untagged", () => {
    expect(ids(applyQuickFilter(all, "untagged"))).toEqual([2, 3]);
  });

  it("splits film and digital", () => {
    expect(ids(applyQuickFilter(all, "film"))).toEqual([1, 2]);
    expect(ids(applyQuickFilter(all, "digital"))).toEqual([3]);
  });
});

describe("usefulQuickFilters", () => {
  it("drops filters that match nothing or everything", () => {
    expect(usefulQuickFilters(QUICK_FILTER_IDS, all, undefined)).toEqual([
      "favourites",
      "untagged",
      "film",
      "digital",
      "top-rated",
      "tags",
    ]);
    expect(usefulQuickFilters(["film", "favourites"], [film], undefined)).toEqual([]);
  });

  it("keeps the one that is on, so it can be turned off", () => {
    expect(usefulQuickFilters(["favourites"], [film], "favourites")).toEqual(["favourites"]);
  });
});
