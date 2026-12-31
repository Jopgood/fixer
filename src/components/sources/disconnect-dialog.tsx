import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { useQuery } from "@tanstack/react-query";
import { CopyIcon, EyeOffIcon, HardDriveIcon } from "lucide-react";
import { useMemo, useState } from "react";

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
import { Button } from "@/components/ui/button";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useCopyLinks } from "@/hooks/use-copy-links";
import { useLastValue } from "@/hooks/use-last-value";
import { useTakeOutSource } from "@/hooks/use-take-out-source";
import { useAllAssets } from "@/lib/api/assets";
import { useLibraryBusy } from "@/lib/api/library";
import { syncsQueryOptions, useDeletionCount, useSources } from "@/lib/api/sources";
import { pluralize } from "@/lib/format";
import { copyable, sourcePhotos } from "@/lib/originals";
import { uiStore, useUi } from "@/stores/ui-store";

/** Asked before a source leaves Fixer, and any photos linked from it with it. */
export function DisconnectDialog() {
  const requested = useUi((s) => s.disconnectRequest);
  const source = useSources().find(({ id }) => id === requested) ?? null;
  const shown = useLastValue(source);
  const assets = useAllAssets();
  const { data: syncs } = useQuery({ ...syncsQueryOptions(shown?.id ?? ""), enabled: shown !== null });
  const deletions = useDeletionCount(shown?.id) ?? 0;
  const takeOut = useTakeOutSource();
  const { ask } = useCopyLinks();
  const busy = useLibraryBusy();
  const [forget, setForget] = useState(false);

  const id = source?.id;
  const now = useMemo(() => (id ? sourcePhotos(assets, id, syncs ?? []) : null), [assets, id, syncs]);
  const { linked, copied } = useLastValue(now) ?? { linked: [], copied: [] };
  const isLinked = linked.length > 0 || !!shown?.linked;
  const verb = shown?.linked ? "Disconnect" : "Remove";

  const close = () => {
    uiStore.actions.dismissDisconnect();
    setForget(false);
  };

  const keep = isLinked
    ? { label: "Keep tags and ratings", note: "Restored if you link this folder again." }
    : { label: "Remember deleted photos", note: "They are skipped if you add this folder again." };
  const drop = isLinked
    ? {
        label: "Forget this folder",
        note: "Moves its tags and ratings to the Trash. If you link it again, photos you deleted come back.",
      }
    : { label: "Forget deleted photos", note: "They are imported if you add this folder again." };

  return (
    <AlertDialog open={source !== null} onOpenChange={(open) => !open && close()}>
      <AlertDialogContent>
        <HotkeysProvider scope="disconnect" exclusive>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {verb} {shown?.name}?
            </AlertDialogTitle>
            <AlertDialogDescription>Files in the folder are not deleted.</AlertDialogDescription>
          </AlertDialogHeader>
          {linked.length + copied.length > 0 && (
            <ul className="flex flex-col gap-2 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground [&>li]:flex [&>li]:items-center [&>li]:gap-2">
              {linked.length > 0 && (
                <li>
                  <EyeOffIcon />
                  {pluralize(linked.length, "photo")} {linked.length === 1 ? "is" : "are"} only linked and
                  will be hidden from Fixer.
                </li>
              )}
              {copied.length > 0 && (
                <li>
                  <HardDriveIcon />
                  {pluralize(copied.length, "photo")} {copied.length === 1 ? "stays" : "stay"} in your vault.
                </li>
              )}
            </ul>
          )}
          {source && copyable(linked, [source]).length > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="justify-self-start"
              disabled={busy}
              onClick={() => {
                close();
                void ask({ source: source.id });
              }}
            >
              <CopyIcon data-icon="inline-start" />
              Copy into the vault instead
            </Button>
          )}
          {(isLinked || deletions > 0) && (
            <RadioGroup
              aria-label="What Fixer remembers"
              value={forget ? "forget" : "keep"}
              onValueChange={(value) => setForget(value === "forget")}
            >
              <Field orientation="horizontal">
                <RadioGroupItem value="keep" id="disconnect-keep" />
                <FieldContent>
                  <FieldLabel htmlFor="disconnect-keep">{keep.label}</FieldLabel>
                  <FieldDescription>{keep.note}</FieldDescription>
                </FieldContent>
              </Field>
              <Field orientation="horizontal">
                <RadioGroupItem value="forget" id="disconnect-forget" />
                <FieldContent>
                  <FieldLabel htmlFor="disconnect-forget">{drop.label}</FieldLabel>
                  <FieldDescription>{drop.note}</FieldDescription>
                </FieldContent>
              </Field>
            </RadioGroup>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant={forget ? "destructive" : "default"}
              onClick={() => source && takeOut(source, forget)}
            >
              {forget ? `${verb} and forget` : shown?.linked ? verb : "Remove source"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </HotkeysProvider>
      </AlertDialogContent>
    </AlertDialog>
  );
}
