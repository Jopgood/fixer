import { describe, expect, it } from "vitest";

import { normaliseTag, tagLabel, tagLeaf, tagMatches, tagWithAncestors } from "@/lib/tags";

describe("tags", () => {
  it("normalises spacing and empty levels", () => {
    expect(normaliseTag(" Places | Boston ")).toBe("Places|Boston");
    expect(normaliseTag("Places||Boston|")).toBe("Places|Boston");
    expect(normaliseTag("  ")).toBe("");
  });

  it("names the leaf and the full path", () => {
    expect(tagLeaf("Places|US|Boston")).toBe("Boston");
    expect(tagLeaf("dusk")).toBe("dusk");
    expect(tagLabel("Places|US|Boston")).toBe("Places › US › Boston");
  });

  it("lists every ancestor, outermost first", () => {
    expect(tagWithAncestors("Places|US|Boston")).toEqual(["Places", "Places|US", "Places|US|Boston"]);
  });

  it("matches a tag and its children, not lookalikes", () => {
    expect(tagMatches("Places|Boston", "Places")).toBe(true);
    expect(tagMatches("Places", "Places")).toBe(true);
    expect(tagMatches("Placesque", "Places")).toBe(false);
  });
});
