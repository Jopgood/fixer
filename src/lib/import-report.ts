import type { ImportReport } from "@/lib/api/library";
import { pluralize } from "@/lib/format";

/** How many photos the vault has that it didn't before. */
export const added = (report: ImportReport) => report.imported + report.restored;

export function reportTitle(report: ImportReport): string {
  return report.restored && !report.imported
    ? `Brought back ${pluralize(report.restored, "photo")}`
    : `Imported ${pluralize(report.imported, "photo")}`;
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
