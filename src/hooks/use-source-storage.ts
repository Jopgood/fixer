import { toast } from "sonner";

import { useCopyLinks } from "@/hooks/use-copy-links";
import { useKeptCopies } from "@/lib/api/library";
import { useCopies, useSetSourceLinked, type SourceState } from "@/lib/api/sources";
import { reported } from "@/lib/query-client";
import { uiStore } from "@/stores/ui-store";

/** Switch a source between copying its photos and linking them, asking first about the ones it has. */
export function useSourceStorage(source: SourceState) {
  const { replaceable } = useCopies(source);
  const kept = useKeptCopies(source.id);
  const { ask } = useCopyLinks();
  const { mutateAsync: setLinked } = useSetSourceLinked();

  return (linked: boolean) => {
    if (!linked) return void ask({ source: source.id });
    if (replaceable > kept) return uiStore.actions.askToReplaceCopies(source.id);
    setLinked({ id: source.id, linked: true })
      .then(() => toast("New photos will be linked."))
      .catch(reported);
  };
}
