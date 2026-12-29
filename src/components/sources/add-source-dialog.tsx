import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { useState } from "react";

import { PreviouslyLinked } from "@/components/sources/previously-linked";
import { StorageChoice } from "@/components/sources/storage-choice";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useSaveNewSource } from "@/hooks/use-save-new-source";
import { useLastValue } from "@/hooks/use-last-value";
import { fileName, homePath } from "@/lib/folder-photos";
import { uiStore, useUi } from "@/stores/ui-store";

/** Asked when adding a folder that could be copied or linked: it can't be changed afterwards. */
export function AddSourceDialog() {
  const request = useUi((s) => s.addSourceRequest);
  const { path, wasLinked } = useLastValue(request) ?? { path: "", wasLinked: false };
  const { saveNewSource, saving } = useSaveNewSource();
  const [choice, setChoice] = useState<boolean | null>(null);
  const linked = choice ?? wasLinked;

  const close = () => {
    uiStore.actions.dismissAddSource();
    setChoice(null);
  };

  const add = async () => {
    if (request && (await saveNewSource(path, linked))) close();
  };

  return (
    <Dialog open={request !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent className="sm:max-w-sm">
        <HotkeysProvider scope="add-source" exclusive>
          <DialogHeader>
            <DialogTitle>Add {fileName(path)}</DialogTitle>
            <DialogDescription className="font-mono text-[11px] wrap-anywhere">
              {homePath(path)}
            </DialogDescription>
          </DialogHeader>
          <StorageChoice
            linked={linked}
            onChange={setChoice}
            copyNote="Each sync copies new photos into the vault."
            linkNote="Only previews, tags and ratings are saved. Originals are not backed up by Fixer."
          />
          {linked && wasLinked && <PreviouslyLinked />}
          <DialogFooter>
            <Button variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button disabled={saving} onClick={() => void add()}>
              Add source
            </Button>
          </DialogFooter>
        </HotkeysProvider>
      </DialogContent>
    </Dialog>
  );
}
