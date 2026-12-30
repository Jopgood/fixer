import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { useState } from "react";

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
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useLastValue } from "@/hooks/use-last-value";
import { useTakeOutSource } from "@/hooks/use-take-out-source";
import { useAllAssets } from "@/lib/api/assets";
import { useSources } from "@/lib/api/sources";
import { pluralize } from "@/lib/format";
import { uiStore, useUi } from "@/stores/ui-store";

/** Asked before a linked source and its photos leave Fixer. */
export function DisconnectDialog() {
  const requested = useUi((s) => s.disconnectRequest);
  const source = useSources().find(({ id }) => id === requested) ?? null;
  const shown = useLastValue(source);
  const assets = useAllAssets();
  const takeOut = useTakeOutSource();
  const [erase, setErase] = useState(false);
  const count = shown ? assets.filter(({ link }) => link?.source === shown.id).length : 0;

  const close = () => {
    uiStore.actions.dismissDisconnect();
    setErase(false);
  };

  return (
    <AlertDialog open={source !== null} onOpenChange={(open) => !open && close()}>
      <AlertDialogContent>
        <HotkeysProvider scope="disconnect" exclusive>
          <AlertDialogHeader>
            <AlertDialogTitle>Disconnect {shown?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              {pluralize(count, "photo")} will be removed from Fixer. Original files are not deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <RadioGroup
            aria-label="Tags and ratings"
            value={erase ? "erase" : "keep"}
            onValueChange={(value) => setErase(value === "erase")}
          >
            <Field orientation="horizontal">
              <RadioGroupItem value="keep" id="disconnect-keep" />
              <FieldContent>
                <FieldLabel htmlFor="disconnect-keep">Keep their tags and ratings</FieldLabel>
                <FieldDescription>Restored if you link this folder again.</FieldDescription>
              </FieldContent>
            </Field>
            <Field orientation="horizontal">
              <RadioGroupItem value="erase" id="disconnect-erase" />
              <FieldContent>
                <FieldLabel htmlFor="disconnect-erase">Erase their tags and ratings</FieldLabel>
                <FieldDescription>
                  Moves them to the Trash. Linking this folder again will not restore them.
                </FieldDescription>
              </FieldContent>
            </Field>
          </RadioGroup>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant={erase ? "destructive" : "default"}
              onClick={() => source && takeOut(source, erase)}
            >
              {erase ? "Disconnect and erase" : "Disconnect"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </HotkeysProvider>
      </AlertDialogContent>
    </AlertDialog>
  );
}
