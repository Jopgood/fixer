import { describe, expect, it } from "vitest";

import { parseIso } from "@/lib/film";

describe("parseIso", () => {
  it("keeps a positive whole number and treats anything else as box speed", () => {
    expect(parseIso("400")).toBe(400);
    expect(parseIso("1600 ")).toBe(1600);
    expect(parseIso("")).toBeNull();
    expect(parseIso("0")).toBeNull();
    expect(parseIso("-5")).toBeNull();
    expect(parseIso("fast")).toBeNull();
  });
});
