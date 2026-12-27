import { useIsImporting, useLibraryBusy } from "@/lib/api/library";
import { useSuggesting } from "@/lib/api/suggestions";
import { useRestartToUpdate, useUpdateInfo } from "@/lib/api/updates";

/** Restarting into the downloaded version, and what it has to wait for. */
export function useRestart() {
  const ready = useUpdateInfo()?.ready ?? null;
  const { mutate, isPending } = useRestartToUpdate();
  const importing = useIsImporting();
  const busy = useLibraryBusy();
  const suggesting = useSuggesting();

  const waitingFor = importing
    ? "An import is running."
    : busy
      ? "Fixer is working on your library."
      : suggesting
        ? "AI suggestions are running."
        : null;

  return {
    ready,
    waitingFor,
    canRestart: ready !== null && !waitingFor && !isPending,
    restart: () => mutate(),
  };
}
