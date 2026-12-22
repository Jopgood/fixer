import { describe, expect, it } from "vitest";

import { isBefore, isPartialDate, joinTime, readDate, stepDate } from "@/lib/dates";
import { formatDateTime } from "@/lib/format";

it("accepts real dates of any precision", () => {
  for (const ok of ["2026", "2026-08", "2026-08-14", "2024-02-29"]) expect(isPartialDate(ok), ok).toBe(true);
  for (const bad of ["", "26", "2026-8", "2026-13", "2026-00", "2026-02-30", "aug"]) {
    expect(isPartialDate(bad), bad).toBe(false);
  }
});

describe("readDate", () => {
  const now = new Date(2026, 11, 21);
  const read = (text: string, near = "2026-08") => readDate(text, { near, now, allowTime: true });

  it("keeps the precision that was typed", () => {
    const cases = {
      "": "",
      "2026": "2026",
      "Aug 2026": "2026-08",
      "aug '26": "2026-08",
      "2026-8": "2026-08",
      "8/2026": "2026-08",
      "14 August 2026": "2026-08-14",
      "aug 14, 2026": "2026-08-14",
      "14aug2026": "2026-08-14",
      "sept 3rd, 2026": "2026-09-03",
      "14/8/26": "2026-08-14",
      "14 aug 98": "1998-08-14",
      "29 feb 2024": "2024-02-29",
      yesterday: "2026-12-20",
      "2026-08-14T10:30": "2026-08-14T10:30",
      "14 aug 3pm": "2026-08-14T15:00",
      "14 aug 2026 12:05 am": "2026-08-14T00:05",
    };
    for (const [typed, date] of Object.entries(cases)) expect(read(typed), typed).toEqual({ date });
  });

  it("takes what's missing from the nearby date", () => {
    expect(read("14")).toEqual({ date: "2026-08-14" });
    expect(read("3 mar", "2025-12")).toEqual({ date: "2026-03-03" });
    expect(read("dec", "2026-01-04")).toEqual({ date: "2025-12" });
    expect(read("mar", "2024")).toEqual({ date: "2024-03" });
    expect(read("mar", "")).toEqual({ date: "2026-03" });
    expect(read("25 dec", "")).toEqual({ date: "2025-12-25" });
    expect(read("14", "2026").date).toBeNull();
  });

  it("offers the other reading of an ambiguous date", () => {
    expect(read("3/4/2026")).toEqual({ date: "2026-04-03", alternative: "2026-03-04" });
    expect(read("aug 26")).toEqual({ date: "2026-08-26", alternative: "2026-08" });
    expect(read("aug 26 10:30")).toEqual({ date: "2026-08-26T10:30" });
    expect(read("8/14/2026")).toEqual({ date: "2026-08-14" });
  });

  it("says why it can't read something", () => {
    const cases = {
      "31 feb 2026": "Feb 2026 has 28 days",
      "2026-13": "There’s no month 13",
      "0026": "Check the year",
      "last summer": "Not a date yet",
      mayor: "Not a date yet",
      "aug 2026 10:30": "Add a day before the time",
      "10:30": "Add a day before the time",
      "14 aug 25:00": "That time doesn’t exist",
      "14 Aug 2026, 16:4": "Not a time yet",
      "aug 14, 202": "Not a date yet",
    };
    for (const [typed, error] of Object.entries(cases)) {
      expect(read(typed), typed).toEqual({ date: null, error });
    }
    expect(readDate("14 aug 2026 10:30").date).toBeNull();
  });

  it("reads a time from its own box", () => {
    const times = {
      "16:45": "T16:45",
      "1645": "T16:45",
      "16.45": "T16:45",
      "4:45pm": "T16:45",
      "445 pm": "T16:45",
      "905": "T09:05",
      "4pm": "T16:00",
      " ": "",
    };
    for (const [typed, time] of Object.entries(times)) {
      expect(read(joinTime("14 Aug 2026", typed)), typed).toEqual({ date: `2026-08-14${time}` });
    }
    for (const typed of ["1", "16", "16:4", "4:45p", "soon"]) {
      expect(read(joinTime("14 Aug 2026", typed)), typed).toEqual({ date: null, error: "Not a time yet" });
    }
    expect(read(joinTime("14 Aug 2026", "2575")).date).toBeNull();
  });

  it("reads back what the field shows", () => {
    for (const date of ["2026", "2026-08", "2026-08-14", "2026-08-14T10:30"]) {
      expect(read(formatDateTime(date))).toEqual({ date });
    }
  });
});

it("steps the smallest part that's known", () => {
  expect(stepDate("2026", -1)).toBe("2025");
  expect(stepDate("2026-12", 1)).toBe("2027-01");
  expect(stepDate("2026-08-31", 1)).toBe("2026-09-01");
  expect(stepDate("2026-03-01T10:30", -1)).toBe("2026-02-28T10:30");
});

it("compares dates only as far as both are known", () => {
  expect(isBefore("2026-07", "2026-08-14")).toBe(true);
  expect(isBefore("2026-08", "2026-08-14")).toBe(false);
  expect(isBefore("2026-08-14T10:30", "2026-08-14")).toBe(false);
});
