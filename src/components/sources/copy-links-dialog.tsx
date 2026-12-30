import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { CloudDownloadIcon, FileQuestionIcon, FolderSyncIcon, HardDriveIcon, StarIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useCopyLinks } from "@/hooks/use-copy-links";
import { useLastValue } from "@/hooks/use-last-value";
import { hasRoom } from "@/lib/copy-report";
import { formatSize, pluralize } from "@/lib/format";
import { uiStore, useUi } from "@/stores/ui-store";

/** Asked before linked photos are copied into the vault, when that takes more than copying a file or two. */
export function CopyLinksDialog() {
  const request = useUi((s) => s.copyLinksRequest);
  const shown = useLastValue(request);
  const { copy } = useCopyLinks();
  if (!shown) return null;

  const { photos, links } = shown;
  const { count, size, onlineOnly, downloadSize, unavailable, free } = links;

  return (
    <AlertDialog open={request !== null} onOpenChange={(open) => !open && uiStore.actions.dismissCopyLinks()}>
      <AlertDialogContent>
        <HotkeysProvider scope="copy-links" exclusive>
          <AlertDialogHeader>
            <AlertDialogTitle>Copy {pluralize(count, "photo")} into the vault?</AlertDialogTitle>
            <AlertDialogDescription>Original files are not changed.</AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="flex flex-col gap-2 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground [&>li]:flex [&>li]:items-center [&>li]:gap-2">
            <li>
              <HardDriveIcon />
              Uses {formatSize(size)}. {formatSize(free)} free on this disk.
            </li>
            {onlineOnly > 0 && (
              <li>
                <CloudDownloadIcon />
                {pluralize(onlineOnly, "photo")} {onlineOnly === 1 ? "is" : "are"} online only and will be
                downloaded first ({formatSize(downloadSize)}).
              </li>
            )}
            {unavailable > 0 && (
              <li>
                <FileQuestionIcon />
                {pluralize(unavailable, "photo")}{" "}
                {unavailable === 1
                  ? "stays linked because its original is not available."
                  : "stay linked because their originals are not available."}
              </li>
            )}
            <li>
              <StarIcon />
              Tags, ratings and collections are kept.
            </li>
            {"source" in photos && (
              <li>
                <FolderSyncIcon />
                New photos from this folder will be copied too.
              </li>
            )}
          </ul>
          {!hasRoom(links) && (
            <Alert variant="destructive">
              <AlertTitle>Not enough space</AlertTitle>
              <AlertDescription>Free up {formatSize(size - free)} to continue.</AlertDescription>
            </Alert>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={!hasRoom(links)} onClick={() => void copy(photos)}>
              {count === 1 ? "Copy photo" : "Copy photos"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </HotkeysProvider>
      </AlertDialogContent>
    </AlertDialog>
  );
}
