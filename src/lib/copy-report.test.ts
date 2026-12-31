import { expect, test } from "vitest";

import { copyDetail, copyTitle, needsConfirming } from "@/lib/copy-report";

const report = { copied: 3, unavailable: 0, failed: [], stopped: false };
const links = { count: 3, size: 30, onlineOnly: 0, downloadSize: 0, unavailable: 0, free: 30 };

test("needsConfirming only when copying downloads, leaves some behind or won't fit", () => {
  expect(needsConfirming(links)).toBe(false);
  expect(needsConfirming({ ...links, onlineOnly: 1 })).toBe(true);
  expect(needsConfirming({ ...links, unavailable: 1 })).toBe(true);
  expect(needsConfirming({ ...links, free: 29 })).toBe(true);
});

test("copyTitle says how many went into the vault", () => {
  expect(copyTitle(report)).toBe("3 photos copied into your vault");
  expect(copyTitle({ ...report, stopped: true, copied: 1 })).toBe("Stopped with 1 photo copied");
  expect(copyTitle({ ...report, copied: 0 })).toBe("No photos copied");
});

test("copyDetail says what stayed linked, and why when it's one", () => {
  expect(copyDetail(report)).toBeUndefined();
  expect(copyDetail({ ...report, failed: ["a.jpg: gone"] })).toBe("a.jpg: gone");
  expect(copyDetail({ ...report, unavailable: 2, failed: ["a", "b"] })).toBe(
    "2 still linked, original not available · 2 failed",
  );
});
