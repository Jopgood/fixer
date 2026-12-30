import { expect, test } from "vitest";

import { replaceDetail, replaceTitle } from "@/lib/replace-report";

const report = { replaced: 12, kept: 0, failed: [], stopped: false };

test("replaceTitle says how many copies went and where they are", () => {
  expect(replaceTitle(report)).toBe("12 copies replaced. They are in the Trash.");
  expect(replaceTitle({ ...report, replaced: 1 })).toBe("1 copy replaced. It is in the Trash.");
  expect(replaceTitle({ ...report, replaced: 0 })).toBe("No copies replaced");
  expect(replaceTitle({ ...report, stopped: true })).toBe("Stopped with 12 copies replaced");
});

test("replaceDetail says what stayed", () => {
  expect(replaceDetail(report)).toBeUndefined();
  expect(replaceDetail({ ...report, kept: 2, failed: ["a: b"] })).toBe(
    "2 kept, original changed since they were copied in · 1 failed",
  );
});
