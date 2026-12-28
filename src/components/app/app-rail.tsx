import { useNavigate } from "@tanstack/react-router";
import { DownloadIcon, EjectIcon, LayoutGridIcon, RefreshCwIcon } from "lucide-react";

import { RailButton } from "@/components/app/rail-button";
import { UpdateButton } from "@/components/app/update-button";
import { useCloseVault } from "@/hooks/use-close-vault";
import { useCurrentView } from "@/hooks/use-current-view";
import { useLibraryCommands } from "@/hooks/use-library-commands";
import { useRebuild } from "@/hooks/use-rebuild";
import { useLibraryBusy } from "@/lib/api/library";
import { SHORTCUTS } from "@/lib/shortcuts";

export function AppRail() {
  const navigate = useNavigate();
  const inLibrary = useCurrentView() !== null;
  const busy = useLibraryBusy();
  const { importFolder } = useLibraryCommands();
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
      <RailButton icon={DownloadIcon} label={importFolder.label} disabled={busy} onClick={importFolder.run} />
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
