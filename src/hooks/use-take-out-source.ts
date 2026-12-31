import { toast } from "sonner";

import {
  useCopyingSourceId,
  useReplacingSourceId,
  useStopImport,
  useSyncingSourceId,
} from "@/lib/api/library";
import { useRemoveSource, useSaveSource, type SourceState } from "@/lib/api/sources";
import { reported } from "@/lib/query-client";
import { closeWithVault } from "@/lib/vault-toasts";

/** Take a source out of Fixer, stopping what's running on it first. */
export function useTakeOutSource() {
  const removeSource = useRemoveSource();
  const saveSource = useSaveSource();
  const busyIds = [useSyncingSourceId(), useReplacingSourceId(), useCopyingSourceId()];
  const { mutateAsync: stopImport } = useStopImport();

  // `mutate`'s own callbacks are dropped once the dialog this was picked from closes.
  return (source: SourceState, forget: boolean) => {
    const undo = { label: "Undo", onClick: () => saveSource.mutate(source) };
    const done = `${source.name} ${source.linked ? "disconnected" : "removed"}`;
    void (busyIds.includes(source.id) ? stopImport() : Promise.resolve())
      .then(() => removeSource.mutateAsync({ id: source.id, forget }))
      .then(() => {
        if (forget) toast(`${done} and forgotten`);
        else closeWithVault(toast(done, { action: undo }));
      })
      .catch(reported);
  };
}
