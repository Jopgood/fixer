import { useCurrentView } from "@/hooks/use-current-view";
import { useSelectedPhotos } from "@/hooks/use-selected-photos";

const NOTHING: ReturnType<typeof useSelectedPhotos> = { focused: null, many: false, targets: [], ids: [] };

/** What an edit applies to: the selected photos, unless they're in Recently Deleted. */
export function useEditTargets() {
  const view = useCurrentView();
  const selected = useSelectedPhotos();
  return view?.kind === "deleted" ? NOTHING : selected;
}
