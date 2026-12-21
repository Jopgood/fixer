import { z } from "zod";

const isoDay = z.iso.date();

/** A real `2026`, `2026-08` or `2026-08-14`; the same rule as `check_partial` in Rust. */
export function isPartialDate(text: string): boolean {
  if (!/^\d{4}(-\d{2}){0,2}$/.test(text)) return false;
  return isoDay.safeParse(text + "-01-01".slice(text.length - 4)).success;
}
