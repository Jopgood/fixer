import type { ReplaceReport } from "@/lib/api/library";
import { pluralize } from "@/lib/format";

export function replaceTitle({ replaced, stopped }: ReplaceReport): string {
  const copies = pluralize(replaced, "copy", "copies");
  if (stopped) return `Stopped with ${copies} replaced`;
  if (!replaced) return "No copies replaced";
  return `${copies} replaced. ${replaced === 1 ? "It is" : "They are"} in the Trash.`;
}

export function replaceDetail({ kept, failed }: ReplaceReport): string | undefined {
  const parts = [
    kept &&
      `${kept.toLocaleString()} kept, original changed since ${kept === 1 ? "it was" : "they were"} copied in`,
    failed.length && `${failed.length.toLocaleString()} failed`,
  ];
  return parts.filter(Boolean).join(" · ") || undefined;
}
