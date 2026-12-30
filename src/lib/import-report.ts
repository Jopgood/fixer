import type { ImportReport, Progress } from "@/lib/api/library";
import { pluralize } from "@/lib/format";

/** How many photos the vault has that it didn't before. */
export const added = (report: ImportReport) => report.imported + report.restored;

/** "restored" when all of them came out of Recently Deleted. */
export const addedVerb = (report: ImportReport) =>
  report.restored > 0 && report.imported === 0 ? "restored" : "added";

export function reportTitle(report: ImportReport, linked = false): string {
  if (report.stopped) return `Stopped with ${pluralize(added(report), "photo")} added`;
  return report.restored && !report.imported
    ? `Brought back ${pluralize(report.restored, "photo")}`
    : `${linked ? "Linked" : "Imported"} ${pluralize(report.imported, "photo")}`;
}

/** How far an import is. Each photo counts twice: once looked at, once copied or linked. */
export function progressDetail(progress: Progress | null, linked = false): string {
  if (!progress?.total) return "Finding photos…";
  const photos = progress.total / 2;
  return progress.done <= photos
    ? `Looking for new photos: ${progress.done.toLocaleString()} of ${photos.toLocaleString()}`
    : `${linked ? "Making previews" : "Copying new photos"}: ${(progress.total - progress.done).toLocaleString()} to go`;
}

/** What else happened, for the line under the title. */
export function reportDetail(report: ImportReport): string | undefined {
  const parts = [
    report.imported && report.restored && `${report.restored.toLocaleString()} restored`,
    report.duplicates && `${report.duplicates.toLocaleString()} already here`,
    report.deleted && `${report.deleted.toLocaleString()} deleted before, skipped`,
    report.undated && `${report.undated.toLocaleString()} with no date, skipped`,
    report.videos && `${pluralize(report.videos, "video")} skipped`,
    report.other && `${pluralize(report.other, "other file")} skipped`,
    report.failed.length && `${report.failed.length.toLocaleString()} failed`,
  ];
  return parts.filter(Boolean).join(" · ") || undefined;
}
