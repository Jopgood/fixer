import { z } from "zod";

const isoDay = z.iso.date();

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_NAMES = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

/** A real `2026`, `2026-08` or `2026-08-14`; the same rule as `check_partial` in Rust. */
export function isPartialDate(text: string): boolean {
  if (!/^\d{4}(-\d{2}){0,2}$/.test(text)) return false;
  return isoDay.safeParse(text + "-01-01".slice(text.length - 4)).success;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** `2026`, `2026-08` or `2026-08-14`, as precise as the parts given. */
export function toPartialDate(year: number, month?: number, day?: number): string {
  return [String(year), month && pad(month), day && pad(day)].filter(Boolean).join("-");
}

export type DateParts = { year?: number; month?: number; day?: number; time: string };

export function dateParts(date: string): DateParts {
  const [day = "", time = ""] = date.split("T");
  const [y, m, d] = day.split("-").filter(Boolean).map(Number);
  return { year: y, month: m, day: d, time };
}

export const daysInMonth = (year: number, month: number) => new Date(year, month, 0).getDate();

/** 0 for Monday to 6 for Sunday. */
export const weekdayIndex = (year: number, month: number, day: number) =>
  (new Date(year, month - 1, day).getDay() + 6) % 7;

/** Whether `date` is certainly earlier: `2026-08` isn't before `2026-08-14`, it may contain it. */
export function isBefore(date: string, other: string): boolean {
  const length = Math.min(date.length, other.length, 10);
  return date.slice(0, length) < other.slice(0, length);
}

/** One more or less of the smallest part that's known: a year, a month or a day. */
export function stepDate(date: string, by: 1 | -1): string {
  const { year = 0, month, day, time } = dateParts(date);
  if (!month) return toPartialDate(year + by);
  const moved = day ? new Date(year, month - 1, day + by) : new Date(year, month - 1 + by, 1);
  const next = toPartialDate(moved.getFullYear(), moved.getMonth() + 1, day && moved.getDate());
  return time ? `${next}T${time}` : next;
}

export type DateReading = { date: string; alternative?: string } | { date: null; error: string };

type ReadOptions = {
  allowTime?: boolean;
  /** A date to take a missing year or month from. */
  near?: string;
  now?: Date;
};

const refuse = (error: string): DateReading => ({ date: null, error });

/**
 * A date as a person types it (`aug 2026`, `14/8/26`, `yesterday`) to the way
 * it's stored, never more precise than what was typed. Day comes before month;
 * `alternative` is the other way to read it, when there is one.
 */
export function readDate(text: string, options: ReadOptions = {}): DateReading {
  const { allowTime = false, near = "", now = new Date() } = options;
  const typed = text
    .toLowerCase()
    .replace(/,/g, " ")
    .replace(/(\d)(st|nd|rd|th)\b/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  if (!typed) return { date: "" };

  const clock = splitTime(typed);
  if (!clock) return refuse("That time doesn’t exist");
  if (clock.time && !allowTime) return refuse("Only a single frame can have a time");
  const reading = readDay(clock.rest, near, now);
  if (allowTime && reading.date === null && !clock.time) {
    const day = /^(.*\d{4}),/.exec(text)?.[1] ?? "";
    if (readDate(day, { near, now }).date?.length === 10) return refuse("Not a time yet");
  }
  if (!clock.time || reading.date === null) return reading;
  if (reading.date.length < 10) return refuse("Add a day before the time");
  return {
    date: `${reading.date}T${clock.time}`,
    // A time only fits a reading that has a day.
    ...(reading.alternative?.length === 10 && { alternative: `${reading.alternative}T${clock.time}` }),
  };
}

/** A day with a time as it's being typed into a box of its own, for `readDate`. Takes `1645` and `16.45` too. */
export function joinTime(day: string, time: string): string {
  const typed = time.trim().replace(/^(\d{1,2})\.?(\d{2})(?!\d)/, "$1:$2");
  return typed ? `${day}, ${typed}` : day;
}

/** Takes `10:30` or `3pm` off the end; null if there's no such time. */
function splitTime(typed: string): { rest: string; time: string } | null {
  const match =
    /(?:^|[t ])(?:at )?(\d{1,2}):(\d{2}) ?(am|pm)?$/.exec(typed) ??
    /(?:^| )(?:at )?(\d{1,2})() ?(am|pm)$/.exec(typed);
  if (!match) return { rest: typed, time: "" };
  const [, hourText, minuteText, half] = match;
  const hour = Number(hourText);
  const minute = Number(minuteText);
  if (minute > 59 || (half ? hour < 1 || hour > 12 : hour > 23)) return null;
  const hour24 = half ? (hour % 12) + (half === "pm" ? 12 : 0) : hour;
  return { rest: typed.slice(0, match.index).trim(), time: `${pad(hour24)}:${pad(minute)}` };
}

function readDay(typed: string, near: string, now: Date): DateReading {
  if (!typed) return { date: "" };
  if (typed === "today" || typed === "yesterday") {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (typed === "today" ? 0 : 1));
    return checked(day.getFullYear(), day.getMonth() + 1, day.getDate());
  }

  const yearFirst = /^(\d{4})(?:[-/. ](\d{1,2})(?:[-/. ](\d{1,2}))?)?$/.exec(typed);
  if (yearFirst) {
    const [, year, month, day] = yearFirst;
    return checked(Number(year), month ? Number(month) : undefined, day ? Number(day) : undefined);
  }
  const numbers = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d{2})$/.exec(typed);
  if (numbers) {
    const [first, second] = [Number(numbers[1]), Number(numbers[2])];
    const year = fullYear(numbers[3] ?? "", now);
    return eitherWay(checked(year, second, first), checked(year, first, second));
  }
  const monthYear = /^(\d{1,2})[-/. ](\d{4})$/.exec(typed);
  if (monthYear) return checked(Number(monthYear[2]), Number(monthYear[1]));
  const nearby = dateParts(near);
  if (/^\d{1,2}$/.test(typed) && nearby.year && nearby.month) {
    return checked(nearby.year, nearby.month, Number(typed));
  }
  return readNamedMonth(typed, near, now);
}

/** `august`, `aug 2026`, `aug '26`, `14 aug`, `14aug2026`, `aug 14 2026`. */
function readNamedMonth(typed: string, near: string, now: Date): DateReading {
  const words = typed
    .replace(/(\d)([a-z])/g, "$1 $2")
    .replace(/([a-z])(\d)/g, "$1 $2")
    .split(/[-/. ]+/);
  const monthOf = (word: string) =>
    word.length < 3
      ? 0
      : MONTH_NAMES.findIndex((name) => name.startsWith(word === "sept" ? "sep" : word)) + 1;
  const at = words.findIndex((word) => monthOf(word) > 0);
  const month = monthOf(words[at] ?? "");
  const rest = words.filter((_, i) => i !== at);
  if (!month || rest.length > 2 || !rest.every((word) => /^(['’]\d{2}|\d{1,2}|\d{4})$/.test(word))) {
    return refuse("Not a date yet");
  }

  const [first, second] = rest;
  if (first === undefined) return checked(guessYear(month, 1, near, now), month);
  if (second !== undefined) {
    return first.length === 4
      ? checked(Number(first), month, Number(second))
      : checked(fullYear(second, now), month, Number(first));
  }
  if (first.length > 2) return checked(fullYear(first, now), month);
  const asDay = checked(guessYear(month, Number(first), near, now), month, Number(first));
  // `aug 26` may be a year, `26 aug` isn't.
  return at === 0 && first.length === 2 ? eitherWay(asDay, checked(fullYear(first, now), month)) : asDay;
}

function checked(year: number, month?: number, day?: number): DateReading {
  if (year < 1800 || year > 2099) return refuse("Check the year");
  if (month !== undefined && (month < 1 || month > 12)) return refuse(`There’s no month ${month}`);
  if (month !== undefined && day !== undefined) {
    const days = daysInMonth(year, month);
    if (day < 1 || day > days) return refuse(`${MONTHS[month - 1]} ${year} has ${days} days`);
  }
  return { date: toPartialDate(year, month, day) };
}

function eitherWay(likely: DateReading, other: DateReading): DateReading {
  if (likely.date === null) return other.date === null ? likely : other;
  if (other.date === null || other.date === likely.date) return likely;
  return { date: likely.date, alternative: other.date };
}

/** `26` or `'26` → 2026, `98` → 1998: this century up to next year, else the last one. */
function fullYear(text: string, now: Date): number {
  const digits = text.replace(/\D/g, "");
  const year = Number(digits);
  if (digits.length === 4) return year;
  return year <= (now.getFullYear() % 100) + 1 ? 2000 + year : 1900 + year;
}

/** The year that puts the month closest to `near`; without one, the latest that isn't in the future. */
function guessYear(month: number, day: number, near: string, now: Date): number {
  const nearby = dateParts(near);
  if (!nearby.year) {
    const thisYear = now.getFullYear();
    return new Date(thisYear, month - 1, day) > now ? thisYear - 1 : thisYear;
  }
  const apart = month - (nearby.month ?? month);
  return nearby.year + (apart > 6 ? -1 : apart < -6 ? 1 : 0);
}
