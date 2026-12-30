import { MONTHS } from "@/lib/dates";

/** `2026` → 2026, `2026-08` → Aug 2026, `2026-08-14` → 14 Aug 2026. Any time is dropped. */
export function formatDate(date: string | null | undefined): string {
  if (!date) return "";
  const [year, month, day] = date.slice(0, 10).split("-");
  return [day && String(Number(day)), month && MONTHS[Number(month) - 1], year].filter(Boolean).join(" ");
}

/** Like `formatDate`, with the time if there is one: `14 Aug 2026, 10:30`. */
export function formatDateTime(date: string): string {
  const time = date.slice(11, 16);
  return time ? `${formatDate(date)}, ${time}` : formatDate(date);
}

/** One date, or `from – to` when they differ. */
export function formatDateRange(from: string, to: string): string {
  return to && to !== from ? `${formatDate(from)} – ${formatDate(to)}` : formatDate(from);
}

/** `just now`, `5 min ago`, `3 h ago`, then the date. */
export function formatRelativeTime(iso: string, now = Date.now()): string {
  const minutes = Math.round((now - Date.parse(iso)) / 60_000);
  if (!(minutes >= 1)) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} h ago`;
  return formatDate(iso.slice(0, 10));
}

/** `Today`, `Yesterday`, `24 December`, `24 December 2025` in another year. */
export function formatDay(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const midnight = (day: Date) => new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  const daysAgo = Math.round((midnight(now) - midnight(date)) / 86_400_000);
  if (daysAgo === 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  return formatDayOfYear(iso, now);
}

/** Like `formatDay`, for text that's still read tomorrow: `24 December`. */
export function formatDayOfYear(iso: string, now = new Date()): string {
  const date = new Date(iso);
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
}

/** `Sunday 27 December`, with the year if it's another one. */
export function formatWeekday(iso: string, now = new Date()): string {
  const date = new Date(iso);
  return date
    .toLocaleDateString("en-GB", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
    })
    .replace(",", "");
}

/** `December 2026`. */
export function formatMonth(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

/** Like `formatDay`, with the time while it's recent enough to matter: `Today, 09:40`. */
export function formatDayAndTime(iso: string, now = new Date()): string {
  const day = formatDay(iso, now);
  if (day !== "Today") return day;
  return `${day}, ${new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
}

/** `1 photo`, `36 photos`. */
export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count.toLocaleString()} ${count === 1 ? singular : plural}`;
}

/** The name a person gave the photo, else its file name. */
export function displayName(asset: { title: string | null; originalFilename: string }): string {
  return asset.title || asset.originalFilename;
}

/** `151_000_000` → `151 MB`, `2_900_000_000` → `2.9 GB`. */
export function formatSize(bytes: number): string {
  if (bytes >= 999_500_000) {
    const gigabytes = bytes / 1_000_000_000;
    return `${gigabytes < 10 ? Number(gigabytes.toFixed(1)) : Math.round(gigabytes).toLocaleString()} GB`;
  }
  if (bytes > 0 && bytes < 1_000_000) return `${Math.ceil(bytes / 1000)} KB`;
  return `${Math.round(bytes / 1_000_000)} MB`;
}
