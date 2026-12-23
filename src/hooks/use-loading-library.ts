import { useAssets } from "@/lib/api/assets";
import { useIsSyncing } from "@/lib/api/library";
import { useActivity } from "@/stores/activity-store";

/** No photo is in the library yet, but a sync is looking for them or reading them. */
export function useLoadingLibrary(): boolean {
  const empty = useAssets().length === 0;
  const syncing = useIsSyncing();
  const reading = useActivity((s) => s.readingPhotos);
  return empty && (syncing || reading);
}
