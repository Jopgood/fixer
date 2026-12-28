import { expect, it } from "vitest";

import { dueForClearing } from "@/lib/clear-out";
import { makeAsset } from "@/test/fixtures";

it("takes only photos deleted longer ago than the period", () => {
  const now = Date.parse("2026-12-28T12:00:00Z");
  const old = makeAsset({ id: 1, deletedAt: "2026-11-28T11:59:00Z" });
  const recent = makeAsset({ id: 2, deletedAt: "2026-11-28T12:01:00Z" });
  expect(dueForClearing([old, recent], 30, now)).toEqual([old]);
  expect(dueForClearing([old, recent], 90, now)).toEqual([]);
});
