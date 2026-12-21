import { expect, it } from "vitest";

import { isPartialDate } from "@/lib/dates";

it("accepts real dates of any precision", () => {
  for (const ok of ["2026", "2026-08", "2026-08-14", "2024-02-29"]) expect(isPartialDate(ok), ok).toBe(true);
  for (const bad of ["", "26", "2026-8", "2026-13", "2026-00", "2026-02-30", "aug"]) {
    expect(isPartialDate(bad), bad).toBe(false);
  }
});
