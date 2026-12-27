import { useNavigate } from "@tanstack/react-router";
import { DownloadIcon, EjectIcon, LayoutGridIcon, RefreshCwIcon } from "lucide-react";

import { RailButton } from "@/components/app/rail-button";
import { UpdateButton } from "@/components/app/update-button";
import { useCloseVault } from "@/hooks/use-close-vault";
import { useCurrentView } from "@/hooks/use-current-view";
import { useImportPhotos } from "@/hooks/use-import-photos";
import { useLibraryBusy } from "@/lib/api/library";
import { useRebuild } from "@/hooks/use-rebuild";
import { SHORTCUTS } from "@/lib/shortcuts";

export function AppRail() {
  const navigate = useNavigate();
  const inLibrary = useCurrentView() !== null;
  const busy = useLibraryBusy();
  const importPhotos = useImportPhotos();
  const rebuild = useRebuild();
  const closeVault = useCloseVault();

  return (
    <div data-tauri-drag-region className="flex w-13 flex-none flex-col items-center gap-1.5 pt-9 pb-1">
      <RailButton
        icon={LayoutGridIcon}
        label="Library"
        active={inLibrary}
        onClick={() => void navigate({ to: "/photos" })}
      />
      <RailButton icon={DownloadIcon} label="Import folder…" disabled={busy} onClick={importPhotos} />
      <span data-tauri-drag-region className="flex-1" />
      <UpdateButton />
      <RailButton
        icon={RefreshCwIcon}
        label="Rebuild index"
        shortcut={SHORTCUTS.rebuildIndex}
        disabled={busy}
        onClick={rebuild}
      />
      <RailButton icon={EjectIcon} label="Close vault" disabled={busy} onClick={closeVault} />
    </div>
  );
}
