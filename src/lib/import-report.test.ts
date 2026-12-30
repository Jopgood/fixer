import { expect, test } from "vitest";

import { addedVerb, progressDetail, reportTitle } from "@/lib/import-report";

test("progressDetail looks through every photo, then counts down the new ones", () => {
  expect(progressDetail(null)).toBe("Finding photos…");
  expect(progressDetail({ done: 0, total: 0 })).toBe("Finding photos…");
  expect(progressDetail({ done: 3, total: 20 })).toBe("Looking for new photos: 3 of 10");
  expect(progressDetail({ done: 17, total: 20 })).toBe("Copying new photos: 3 to go");
  expect(progressDetail({ done: 17, total: 20 }, true)).toBe("Making previews: 3 to go");
});

const report = {
  imported: 2,
  duplicates: 0,
  deleted: 0,
  restored: 1,
  undated: 0,
  videos: 0,
  other: 0,
  failed: [],
  stopped: true,
  review: null,
};

test("reportTitle says when an import was stopped", () => {
  expect(reportTitle(report)).toBe("Stopped with 3 photos added");
  expect(reportTitle({ ...report, stopped: false })).toBe("Imported 2 photos");
  expect(reportTitle({ ...report, stopped: false }, true)).toBe("Linked 2 photos");
});

test("addedVerb says restored only when nothing new came in", () => {
  expect(addedVerb(report)).toBe("added");
  expect(addedVerb({ ...report, imported: 0 })).toBe("restored");
  expect(addedVerb({ ...report, imported: 0, restored: 0 })).toBe("added");
});
