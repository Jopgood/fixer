import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { useNavigate } from "@tanstack/react-router";
import type { FormEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useLastValue } from "@/hooks/use-last-value";
import { useRenameView, useSaveView } from "@/lib/api/saved-views";
import { reported } from "@/lib/query-client";
import { searchOf } from "@/lib/saved-views";
import { uiStore, useUi } from "@/stores/ui-store";

/** Asked for a new view's name, or to change one. */
export function NameViewDialog() {
  const request = useUi((s) => s.nameViewRequest);
  const view = useLastValue(request);
  const { mutateAsync: save, isPending: saving } = useSaveView();
  const { mutateAsync: rename, isPending: renaming } = useRenameView();
  const isPending = saving || renaming;
  const navigate = useNavigate();
  const close = uiStore.actions.dismissNameView;
  const isNew = view?.id === "";

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name")).trim();
    if (!request || !name || isPending) return;
    if (!isNew) {
      await rename({ id: request.id, name });
      close();
      return;
    }
    const saved = await save({ ...request, name });
    close();
    await navigate({ to: "/views/$viewId", params: { viewId: saved.id }, search: searchOf(saved) });
  };

  return (
    <Dialog open={request !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent className="sm:max-w-sm">
        <HotkeysProvider scope="name-view" exclusive>
          <form onSubmit={(e) => void submit(e).catch(reported)} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>{isNew ? "Save view" : "Rename view"}</DialogTitle>
              <DialogDescription>
                {isNew
                  ? "Saves these filters to the sidebar. Photos that match later appear in it too."
                  : "Its filters stay the same."}
              </DialogDescription>
            </DialogHeader>
            <Input
              name="name"
              defaultValue={view?.name}
              aria-label="Name"
              placeholder="Name"
              autoFocus
              autoComplete="off"
              onFocus={(e) => e.currentTarget.select()}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                Save
              </Button>
            </DialogFooter>
          </form>
        </HotkeysProvider>
      </DialogContent>
    </Dialog>
  );
}
