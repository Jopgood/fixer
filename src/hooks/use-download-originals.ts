import { toast } from "sonner";

import { useDownloadOriginal } from "@/lib/api/assets";
import { pluralize } from "@/lib/format";
import { activityStore, useActivity } from "@/stores/activity-store";
import { vaultStore } from "@/stores/vault-store";

/** Download online-only originals one after another, carrying on while other screens are open. */
export function useDownloadOriginals() {
  const { mutateAsync } = useDownloadOriginal();
  const downloads = useActivity((s) => s.downloads);

  const start = async (sourceId: string, ids: number[]) => {
    if (activityStore.state.downloads) return;
    const { vault } = vaultStore.state;
    const { setDownloads } = activityStore.actions;
    const stopping = () => !!activityStore.state.downloads?.stopping;
    let done = 0;
    setDownloads({ sourceId, done, total: ids.length, stopping: false });
    try {
      for (const id of ids) {
        if (stopping() || vaultStore.state.vault !== vault) break;
        await mutateAsync(id);
        done += 1;
        setDownloads({ sourceId, done, total: ids.length, stopping: stopping() });
      }
      if (vaultStore.state.vault !== vault) return;
      if (done < ids.length) toast("Download stopped.");
      else toast.success(`Downloaded ${pluralize(done, "photo")}`);
    } catch {
      // The query client has said what went wrong. The rest would most likely fail the same way.
    } finally {
      setDownloads(null);
    }
  };

  const stop = () => {
    const { downloads: running } = activityStore.state;
    if (running) activityStore.actions.setDownloads({ ...running, stopping: true });
  };

  return { downloads, start, stop };
}
