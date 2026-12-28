import { FolderSearchIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Progress } from "@/components/ui/progress";
import type { Progress as Counts } from "@/lib/api/library";
import { placeNoun } from "@/lib/folder-photos";
import { describeError } from "@/lib/query-client";

/** In place of a folder's photos while they're being read, or when they can't be. */
export function FolderScanning({
  path,
  progress,
  error,
  onCancel,
}: {
  path: string;
  progress: Counts | null;
  error: unknown;
  onCancel: () => void;
}) {
  const { done = 0, total = 0 } = progress ?? {};

  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FolderSearchIcon />
        </EmptyMedia>
        <EmptyTitle>
          {error ? `Couldn’t read this ${placeNoun(path)}` : `Reading the ${placeNoun(path)}…`}
        </EmptyTitle>
        <EmptyDescription>
          {error
            ? describeError(error)
            : total > 0 && `${done.toLocaleString()} of ${total.toLocaleString()} photos`}
        </EmptyDescription>
      </EmptyHeader>
      {!error && <Progress value={total ? (done / total) * 100 : 0} className="h-1 w-48" />}
      <EmptyContent>
        <Button variant="outline" size="sm" onClick={onCancel}>
          {error ? "Go back" : "Cancel"}
        </Button>
      </EmptyContent>
    </Empty>
  );
}
