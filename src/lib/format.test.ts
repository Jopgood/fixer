import { describe, expect, it } from "vitest";

import {
  formatDate,
  formatDateRange,
  formatDay,
  formatRelativeTime,
  formatSize,
  pluralize,
} from "@/lib/format";

describe("formatDate", () => {
  it("shows partial dates at the precision given", () => {
    expect(formatDate("2026")).toBe("2026");
    expect(formatDate("2026-08")).toBe("Aug 2026");
    expect(formatDate("2026-08-04")).toBe("4 Aug 2026");
  });

  it("drops any time and copes with nothing", () => {
    expect(formatDate("2026-08-14T09:30:00")).toBe("14 Aug 2026");
    expect(formatDate(null)).toBe("");
    expect(formatDate("")).toBe("");
  });
});

describe("formatDateRange", () => {
  it("collapses a range that starts and ends on the same date", () => {
    expect(formatDateRange("2026-08", "2026-08")).toBe("Aug 2026");
    expect(formatDateRange("2026-08", "")).toBe("Aug 2026");
    expect(formatDateRange("2026-08", "2026-09")).toBe("Aug 2026 – Sep 2026");
  });
});

describe("formatRelativeTime", () => {
  const now = Date.parse("2026-10-20T12:00:00Z");

  it("counts minutes, then hours, then gives the date", () => {
    expect(formatRelativeTime("2026-10-20T12:00:20Z", now)).toBe("just now");
    expect(formatRelativeTime("2026-10-20T11:55:00Z", now)).toBe("5 min ago");
    expect(formatRelativeTime("2026-10-20T09:00:00Z", now)).toBe("3 h ago");
    expect(formatRelativeTime("2026-10-01T09:00:00Z", now)).toBe("1 Oct 2026");
  });
});

describe("pluralize", () => {
  it("picks the singular only for one", () => {
    expect(pluralize(1, "frame")).toBe("1 frame");
    expect(pluralize(0, "frame")).toBe("0 frames");
    expect(pluralize(2, "copy", "copies")).toBe("2 copies");
  });
});

describe("formatDay", () => {
  it("names a day the way people say it", () => {
    const now = new Date(2026, 11, 28, 9);
    expect(formatDay(new Date(2026, 11, 28, 0, 5).toISOString(), now)).toBe("Today");
    expect(formatDay(new Date(2026, 11, 27, 23, 55).toISOString(), now)).toBe("Yesterday");
    expect(formatDay(new Date(2026, 11, 24).toISOString(), now)).toBe("24 December");
    expect(formatDay(new Date(2025, 11, 24).toISOString(), now)).toBe("24 December 2025");
  });
});

it("formatSize keeps sizes short", () => {
  expect([0, 300_000, 999_999, 151_000_000, 999_600_000, 2_900_000_000, 246e9].map(formatSize)).toEqual([
    "0 MB",
    "300 KB",
    "1000 KB",
    "151 MB",
    "1 GB",
    "2.9 GB",
    "246 GB",
  ]);
});
