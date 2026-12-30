import { CloudIcon, CopyCheckIcon, FileQuestionIcon, UnplugIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useDownloadOriginals } from "@/hooks/use-download-originals";
import type { Asset } from "@/lib/api/assets";
import type { SourceState } from "@/lib/api/sources";
import { formatSize, pluralize } from "@/lib/format";
import { totalSize, withoutPreview } from "@/lib/originals";

/** What can't be shown or opened of a linked source's photos, and what to do about it. */
export function LinkedNotices({
  source,
  assets,
  copies,
}: {
  source: SourceState;
  assets: Asset[];
  copies: number;
}) {
  const { downloads, start, stop } = useDownloadOriginals();

  if (!source.connected) {
    return (
      <Alert>
        <UnplugIcon />
        <AlertTitle>{source.name} is not connected</AlertTitle>
        <AlertDescription>
          {assets.length > 0
            ? "Showing previews. Connect it to view photos at full size."
            : "No photos are linked from it. Connect it to sync."}
        </AlertDescription>
      </Alert>
    );
  }

  const blank = withoutPreview(assets);
  const missing = assets.filter(({ link }) => link?.original === "missing").length;
  const running = downloads?.sourceId === source.id ? downloads : null;

  return (
    <>
      {running ? (
        <Alert>
          <CloudIcon />
          <AlertTitle className="tabular-nums">
            Downloading {Math.min(running.done + 1, running.total).toLocaleString()} of{" "}
            {running.total.toLocaleString()}
          </AlertTitle>
          <AlertDescription className="justify-items-stretch gap-3">
            Previews are created as each photo downloads.
            <Progress
              aria-label="Download progress"
              value={(100 * running.done) / running.total}
              className="h-1"
            />
            <Button
              variant="outline"
              size="sm"
              className="justify-self-start"
              disabled={running.stopping}
              onClick={stop}
            >
              {running.stopping ? "Stopping…" : "Stop"}
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        blank.length > 0 && (
          <Alert>
            <CloudIcon />
            <AlertTitle>
              {pluralize(blank.length, "photo")} {blank.length === 1 ? "has" : "have"} no preview
            </AlertTitle>
            <AlertDescription className="gap-3">
              {blank.length === 1
                ? "This photo is online only. Download it to create a preview."
                : "These photos are online only. Download them to create previews."}
              <Button
                variant="outline"
                size="sm"
                disabled={downloads !== null}
                onClick={() =>
                  void start(
                    source.id,
                    blank.map(({ id }) => id),
                  )
                }
              >
                Download {blank.length > 1 && "all "}({formatSize(totalSize(blank))})
              </Button>
            </AlertDescription>
          </Alert>
        )
      )}
      {copies > 0 && (
        <Alert>
          <CopyCheckIcon />
          <AlertTitle>{pluralize(copies, "photo")} already in your vault</AlertTitle>
          <AlertDescription>
            {copies === 1
              ? "It was copied in earlier, so it is not linked."
              : "They were copied in earlier, so they are not linked."}
          </AlertDescription>
        </Alert>
      )}
      {missing > 0 && (
        <Alert>
          <FileQuestionIcon />
          <AlertTitle>{pluralize(missing, "original")} not found</AlertTitle>
          <AlertDescription>
            Moved, renamed or deleted outside Fixer. Previews, tags and ratings are kept.
          </AlertDescription>
        </Alert>
      )}
    </>
  );
}
