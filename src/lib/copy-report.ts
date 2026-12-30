import type { CopyReport } from "@/lib/api/library";
import type { Links } from "@/lib/api/sources";
import { pluralize } from "@/lib/format";

export const hasRoom = ({ size, free }: Links) => size <= free;

/** Whether copying does more than a person would expect of it: downloading, or leaving some behind. */
export function needsConfirming(links: Links): boolean {
  return links.onlineOnly > 0 || links.unavailable > 0 || !hasRoom(links);
}

export function copyTitle({ copied, stopped }: CopyReport): string {
  const photos = pluralize(copied, "photo");
  if (stopped) return `Stopped with ${photos} copied`;
  return copied ? `${photos} copied into your vault` : "No photos copied";
}

export function copyDetail({ unavailable, failed }: CopyReport): string | undefined {
  const parts = [
    unavailable && `${unavailable.toLocaleString()} still linked, original not available`,
    failed.length === 1 ? failed[0] : failed.length && `${failed.length.toLocaleString()} failed`,
  ];
  return parts.filter(Boolean).join(" · ") || undefined;
}
