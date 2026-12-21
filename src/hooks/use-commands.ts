import { useNavigate } from "@tanstack/react-router";

import { useCollections } from "@/lib/api/collections";
import { useRolls } from "@/lib/api/rolls";
import type { Command, CommandGroup } from "@/lib/commands";
import { SHORTCUTS } from "@/lib/shortcuts";
import { uiStore, useUi } from "@/stores/ui-store";

import { useFilters } from "@/hooks/use-filters";
import { useCloseVault } from "@/hooks/use-close-vault";
import { useEditTargets } from "@/hooks/use-edit-targets";
import { useImportPhotos } from "@/hooks/use-import-photos";
import { useKeyCommands } from "@/hooks/use-key-commands";
import { useNewCollection } from "@/hooks/use-new-collection";
import { useCheckVault } from "@/hooks/use-check-vault";
import { useRebuild } from "@/hooks/use-rebuild";
import { useSelectionActions } from "@/hooks/use-selection-actions";
import { useSuggestFlow } from "@/hooks/use-suggest-flow";
import { useViewAssets } from "@/hooks/use-view-assets";

/**
 * Everything the ⌘K menu offers right now. What's selected and which view
 * is open decide what's on the list; every shortcut also appears here.
 */
export function useCommands(): CommandGroup[] {
  const navigate = useNavigate();
  const rolls = useRolls();
  const collections = useCollections();
  const { view, inView } = useViewAssets();
  const { focused, many, targets, ids } = useEditTargets();
  const actions = useSelectionActions();
  const keyed = useKeyCommands();
  const filters = useFilters();
  const loupe = useUi((s) => s.loupe);
  const suggest = useSuggestFlow();
  const newCollection = useNewCollection();
  const importPhotos = useImportPhotos();
  const rebuild = useRebuild();
  const checkVault = useCheckVault();
  const closeVault = useCloseVault();

  const selection: Command[] = focused
    ? [
        ...keyed.selection,
        {
          label: "Back to grid",
          shortcut: SHORTCUTS.back,
          run: () => uiStore.actions.setLoupe(false),
          enabled: loupe,
        },
        ...collections
          .filter((collection) => !targets.every((asset) => asset.collections.includes(collection.id)))
          .map((collection) => ({
            label: `Add to ${collection.name}`,
            shortcut: SHORTCUTS.addToCollection,
            run: () => actions.edit({ kind: "addToCollection", value: collection.id }),
          })),
        { label: "Add to a new collection…", run: () => void newCollection(ids) },
      ]
    : [];

  const thisOne = many ? "selection" : "this frame";
  const ai: Command[] = [
    ...(view?.kind === "roll"
      ? [{ label: "Suggest tags for this roll", run: () => void suggest.ask(inView.map((a) => a.id)) }]
      : []),
    ...(ids.length
      ? [
          { label: `Suggest tags for ${thisOne}`, run: () => void suggest.ask(ids) },
          { label: `Suggest again for ${thisOne}`, run: () => void suggest.ask(ids, true) },
        ]
      : []),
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
    ...rolls.map((roll) => ({
      label: `Go to roll ${roll.name}`,
      run: () => void navigate({ to: "/rolls/$rollId", params: { rollId: roll.id } }),
    })),
    ...collections.map((collection) => ({
      label: `Go to collection ${collection.name}`,
      run: () => void navigate({ to: "/collections/$collectionId", params: { collectionId: collection.id } }),
    })),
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
