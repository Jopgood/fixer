import { toast } from "sonner";

import { useReplacingSourceId, useStopImport, useSyncingSourceId } from "@/lib/api/library";
import { useRemoveSource, useSaveSource, type SourceState } from "@/lib/api/sources";
import { reported } from "@/lib/query-client";
import { closeWithVault } from "@/lib/vault-toasts";

/** Take a source out of Fixer, stopping its sync or the replacing of its copies first. `erase` is for linked ones. */
export function useTakeOutSource() {
  const removeSource = useRemoveSource();
  const saveSource = useSaveSource();
  const syncingId = useSyncingSourceId();
  const replacingId = useReplacingSourceId();
  const { mutateAsync: stopImport } = useStopImport();

  // `mutate`'s own callbacks are dropped once the menu or dialog this was picked from closes.
  return (source: SourceState, erase = false) => {
    const undo = { label: "Undo", onClick: () => saveSource.mutate(source) };
    const isBusy = source.id === syncingId || source.id === replacingId;
    void (isBusy ? stopImport() : Promise.resolve())
      .then(() => removeSource.mutateAsync({ id: source.id, erase }))
      .then(() => {
        if (erase) {
          toast(`${source.name} disconnected`, { description: "Tags and ratings erased." });
        } else {
          const [title, description] = source.linked
            ? [`${source.name} disconnected`, "Tags and ratings saved."]
            : [`${source.name} removed`, "Imported photos stay in your vault."];
          closeWithVault(toast(title, { description, action: undo }));
        }
      })
      .catch(reported);
  };
}
