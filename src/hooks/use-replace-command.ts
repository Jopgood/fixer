import { useLibraryBusy } from "@/lib/api/library";
import { useCopies, type SourceState } from "@/lib/api/sources";
import type { Command } from "@/lib/commands";
import { uiStore } from "@/stores/ui-store";

export function useReplaceCommand(source: SourceState | undefined) {
  const copies = useCopies(source);
  const busy = useLibraryBusy();

  return {
    label: "Replace copies with links…",
    run: () => source && uiStore.actions.askToReplaceCopies(source.id),
    enabled: !!source?.linked && copies.replaceable > 0 && !busy,
  } satisfies Command;
}
