import { useNavigate } from "@tanstack/react-router";

import { useCollections } from "@/lib/api/collections";
import { useRolls } from "@/lib/api/rolls";
import type { Command, CommandGroup } from "@/lib/commands";
import { SHORTCUTS } from "@/lib/shortcuts";

import { useFilters } from "@/hooks/use-filters";
import { useCloseVault } from "@/hooks/use-close-vault";
import { useEditTargets } from "@/hooks/use-edit-targets";
import { useGoToCommands } from "@/hooks/use-go-to-commands";
import { useImportPhotos } from "@/hooks/use-import-photos";
import { useKeyCommands } from "@/hooks/use-key-commands";
import { useNewCollection } from "@/hooks/use-new-collection";
import { useCheckVault } from "@/hooks/use-check-vault";
import { useRebuild } from "@/hooks/use-rebuild";
import { useRollCommands } from "@/hooks/use-roll-commands";
import { useSelectionCommands } from "@/hooks/use-selection-commands";
import { useViewAssets } from "@/hooks/use-view-assets";

/**
 * Everything the ⌘K menu offers right now. What's selected and which view
 * is open decide what's on the list; every shortcut also appears here.
 */
export function useCommands(): CommandGroup[] {
  const navigate = useNavigate();
  const rolls = useRolls();
  const collections = useCollections();
  const { view } = useViewAssets();
  const { focused } = useEditTargets();
  const selected = useSelectionCommands();
  const rollCommands = useRollCommands();
  const goToView = useGoToCommands();
  const keyed = useKeyCommands();
  const filters = useFilters();
  const newCollection = useNewCollection();
  const importPhotos = useImportPhotos();
  const rebuild = useRebuild();
  const checkVault = useCheckVault();
  const closeVault = useCloseVault();

  const openRoll = view?.kind === "roll" ? rolls.find((roll) => roll.id === view.rollId) : undefined;

  const selection: Command[] = focused
    ? [
        ...keyed.selection,
        selected.backToGrid,
        ...selected.addTo.map(({ name, run }) => ({
          label: `Add to ${name}`,
          shortcut: SHORTCUTS.addToCollection,
          run,
        })),
        selected.addToNew,
        selected.removeFromOpen,
        selected.reveal,
      ]
    : [];

  const ai: Command[] = [
    ...(openRoll ? [rollCommands(openRoll).suggest] : []),
    selected.suggest,
    selected.suggestAgain,
  ];

  const clearFilters: Command = {
    label: "Clear filters",
    run: filters.clear,
    enabled: view !== null && filters.active,
  };

  const library: Command[] = [
    { label: "Import folder…", run: () => void importPhotos() },
    { label: "New collection", run: () => void newCollection() },
    { label: "Check vault for changes", run: () => void checkVault() },
    { label: "Rebuild index", shortcut: SHORTCUTS.rebuildIndex, run: () => void rebuild() },
    { label: "Close vault", run: () => void closeVault() },
  ];

  const goTo: Command[] = [
    { label: "Go to All photos", run: () => void navigate({ to: "/photos" }) },
    { label: "Go to Favourites", run: () => void navigate({ to: "/favourites" }) },
    { label: "Go to Digital", run: () => void navigate({ to: "/digital" }) },
    { label: "Open Suggestions", run: () => void navigate({ to: "/suggestions" }) },
    ...rolls.map(goToView.roll),
    ...collections.map(goToView.collection),
    { label: "Go to Kit", run: () => void navigate({ to: "/kit" }) },
    { label: "AI settings", run: () => void navigate({ to: "/settings/ai" }) },
  ];

  return [
    { heading: "Selection", commands: selection },
    { heading: "View", commands: [...keyed.viewing, clearFilters] },
    { heading: "AI", commands: ai },
    { heading: "Library", commands: library },
    { heading: "Go to", commands: goTo },
  ]
    .map((group) => ({ ...group, commands: group.commands.filter((command) => command.enabled !== false) }))
    .filter((group) => group.commands.length > 0);
}
