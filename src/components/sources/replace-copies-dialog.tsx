import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { CheckIcon, StarIcon, Trash2Icon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { useLastValue } from "@/hooks/use-last-value";
import { useReplaceCopies } from "@/hooks/use-replace-copies";
import { useCopies, useSources } from "@/lib/api/sources";
import { formatSize, pluralize } from "@/lib/format";
import { uiStore, useUi } from "@/stores/ui-store";

/** Asked before a linked source's copies in the vault go to the Mac's Trash. */
export function ReplaceCopiesDialog() {
  const requested = useUi((s) => s.replaceCopiesRequest);
  const source = useSources().find(({ id }) => id === requested) ?? null;
  const shown = useLastValue(source);
  const copies = useCopies(shown ?? undefined);
  const { replaceable, size } = useLastValue(source && copies) ?? copies;
  const replace = useReplaceCopies();
  const one = replaceable === 1;

  return (
    <AlertDialog
      open={source !== null}
      onOpenChange={(open) => !open && uiStore.actions.dismissReplaceCopies()}
    >
      <AlertDialogContent>
        <HotkeysProvider scope="replace-copies" exclusive>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Replace {pluralize(replaceable, "copy", "copies")} with {one ? "a link" : "links"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {one ? "The copy" : "The copies"} in your vault will be moved to the Trash. Fixer will use the{" "}
              {one ? "file" : "files"} in {shown?.name} instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="flex flex-col gap-2 [&_svg]:size-4 [&_svg]:text-muted-foreground [&>li]:flex [&>li]:items-center [&>li]:gap-2">
            <li>
              <StarIcon />
              Tags, ratings and collections are kept.
            </li>
            <li>
              <CheckIcon />A copy is only moved if its original is identical.
            </li>
            <li>
              <Trash2Icon />
              Frees {formatSize(size)} once you empty the Trash.
            </li>
          </ul>
          <Alert variant="destructive">
            <AlertDescription>
              {one ? "This photo" : "These photos"} will no longer be backed up by Fixer. Fixer will have no
              other copy of {one ? "it" : "them"}.
            </AlertDescription>
          </Alert>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => source && void replace(source.id)}>
              {one ? "Replace copy" : "Replace copies"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </HotkeysProvider>
      </AlertDialogContent>
    </AlertDialog>
  );
}
