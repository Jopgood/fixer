import { DownloadOriginalButton } from "@/components/detail/download-original-button";
import { useOriginal } from "@/hooks/use-original";
import type { Asset } from "@/lib/api/assets";

/** Where a linked photo's original is, and what that stops. */
export function OriginalStatus({ asset }: { asset: Asset }) {
  const { state, source } = useOriginal(asset);
  if (state === "vault") return null;

  const text = {
    here: `Linked from ${source?.name}. Not backed up by Fixer.`,
    offline: `${source?.name ?? "Its source"} is not connected. Showing a preview. Connect it to view at full size.`,
    onlineOnly: asset.thumb
      ? "Showing a preview. Download the original to view at full size."
      : "No preview available. Download the original to create one.",
    missing: `Original not found in ${source?.name}. Showing a preview.`,
  }[state];

  return (
    <div className="flex flex-col items-start gap-2 text-xs text-muted-foreground">
      <p>{text}</p>
      {state === "onlineOnly" && <DownloadOriginalButton asset={asset} />}
    </div>
  );
}
