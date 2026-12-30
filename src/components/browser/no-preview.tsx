import { ImageOffIcon } from "lucide-react";

import { DownloadOriginalButton } from "@/components/detail/download-original-button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { useOriginal } from "@/hooks/use-original";
import type { Asset } from "@/lib/api/assets";

/** In place of a linked photo that has never been read. */
export function NoPreview({ asset }: { asset: Asset }) {
  const { state } = useOriginal(asset);

  return (
    <Empty className="size-full">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ImageOffIcon />
        </EmptyMedia>
        <EmptyTitle>No preview available</EmptyTitle>
        {state === "onlineOnly" && <EmptyDescription>Download the original to create one.</EmptyDescription>}
      </EmptyHeader>
      {state === "onlineOnly" && (
        <EmptyContent>
          <DownloadOriginalButton asset={asset} />
        </EmptyContent>
      )}
    </Empty>
  );
}
