import { DownloadIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useDownloadOne } from "@/hooks/use-download-one";
import type { Asset } from "@/lib/api/assets";
import { formatSize } from "@/lib/format";
import { useActivity } from "@/stores/activity-store";

export function DownloadOriginalButton({ asset }: { asset: Asset }) {
  const { download, downloading } = useDownloadOne();
  const downloadingAll = useActivity((s) => s.downloads !== null);

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={downloading || downloadingAll}
      onClick={() => download(asset.id)}
    >
      {downloading ? <Spinner data-icon="inline-start" /> : <DownloadIcon data-icon="inline-start" />}
      Download original ({formatSize(asset.link?.size ?? 0)})
    </Button>
  );
}
