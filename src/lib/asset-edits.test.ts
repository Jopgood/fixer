import { describe, expect, it } from "vitest";

import { applyEdit, applyReview } from "@/lib/asset-edits";
import { makeAsset, makeSuggestion } from "@/test/fixtures";

describe("applyEdit", () => {
  it("clamps ratings to 0–5", () => {
    expect(applyEdit(makeAsset(), { kind: "rating", value: 9 }).rating).toBe(5);
    expect(applyEdit(makeAsset({ rating: 3 }), { kind: "rating", value: -1 }).rating).toBe(0);
  });

  it("clears a blank title rather than storing spaces", () => {
    expect(applyEdit(makeAsset({ title: "Old" }), { kind: "title", value: "  " }).title).toBeNull();
    expect(applyEdit(makeAsset(), { kind: "title", value: " Lobby " }).title).toBe("Lobby");
  });

  it("adds normalised tags once", () => {
    const asset = makeAsset({ tags: ["dusk"] });
    const next = applyEdit(asset, { kind: "addTags", value: ["dusk", " Places | Boston ", ""] });
    expect(next.tags).toEqual(["dusk", "Places|Boston"]);
  });

  it("adds a photo to a collection only once", () => {
    const asset = makeAsset({ collections: ["c1"] });
    expect(applyEdit(asset, { kind: "addToCollection", value: "c1" })).toBe(asset);
    expect(applyEdit(asset, { kind: "removeFromCollection", value: "c1" }).collections).toEqual([]);
  });
});

describe("applyReview", () => {
  const asset = makeAsset({
    suggestions: [
      makeSuggestion("tag", "dusk"),
      makeSuggestion("place", "Beacon Hill"),
      makeSuggestion("caption", "A street at dusk"),
    ],
  });

  it("accepting everything files places under Places and sets the caption", () => {
    const next = applyReview(asset, true);
    expect(next.suggestions).toEqual([]);
    expect(next.tags).toEqual(["dusk", "Places|Beacon Hill"]);
    expect(next.caption).toBe("A street at dusk");
  });

  it("rejecting one leaves the others waiting and changes nothing else", () => {
    const next = applyReview(asset, false, { kind: "tag", value: "dusk" });
    expect(next.suggestions.map((s) => s.value)).toEqual(["Beacon Hill", "A street at dusk"]);
    expect(next.tags).toEqual([]);
  });
});
