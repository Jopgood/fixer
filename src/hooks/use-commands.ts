import type { RegisterableHotkey } from "@tanstack/react-hotkeys";
import { useNavigate } from "@tanstack/react-router";

import { useCollections } from "@/lib/api/collections";
import { useRolls } from "@/lib/api/rolls";
import { RATING_KEYS, SHORTCUTS } from "@/lib/shortcuts";
import { uiStore, useUi } from "@/stores/ui-store";

import { useBrowseSearch, useUpdateBrowseSearch } from "@/hooks/use-browse-search";
import { useCloseVault } from "@/hooks/use-close-vault";
import { useEditTargets } from "@/hooks/use-edit-targets";
import { useImportPhotos } from "@/hooks/use-import-photos";
import { useNewCollection } from "@/hooks/use-new-collection";
import { usePresent } from "@/hooks/use-present";
import { useRebuild } from "@/hooks/use-rebuild";
import { useSelectionActions } from "@/hooks/use-selection-actions";
import { useSuggestFlow } from "@/hooks/use-suggest-flow";
import { useViewAssets } from "@/hooks/use-view-assets";

export type Command = {
  label: string;
  /** A hotkey in TanStack Hotkeys' spelling, shown beside the label. */
  shortcut?: RegisterableHotkey;
  run: () => void;
};

export type CommandGroup = { heading: string; commands: Command[] };

/**
 * Everything the ⌘K menu offers right now. What's selected and which view
 * is open decide what's on the list; every shortcut also appears here.
 */
export function useCommands(): CommandGroup[] {
  const navigate = useNavigate();
  const rolls = useRolls();
  const collections = useCollections();
  const { view, inView, visible } = useViewAssets();
  const { focused, many, targets, ids } = useEditTargets();
  const actions = useSelectionActions();
  const loupe = useUi((s) => s.loupe);
  const { filter } = useBrowseSearch();
  const updateSearch = useUpdateBrowseSearch();
  const present = usePresent();
  const suggest = useSuggestFlow();
  const newCollection = useNewCollection();
  const importPhotos = useImportPhotos();
  const rebuild = useRebuild();
  const closeVault = useCloseVault();

  const selection: Command[] = focused
    ? [
        {
          label: actions.allFavourite ? "Remove from favourites" : "Add to favourites",
          shortcut: SHORTCUTS.favourite,
          run: actions.toggleFavourite,
        },
        ...RATING_KEYS.map((key, stars) => ({
          label: stars ? `Rate ${"★".repeat(stars)}` : "Clear rating",
          shortcut: key,
          run: () => actions.rate(stars),
        })),
        ...(many
          ? []
          : [
              loupe
                ? { label: "Back to grid", shortcut: SHORTCUTS.back, run: () => uiStore.actions.setLoupe(false) }
                : { label: "Open large", shortcut: SHORTCUTS.openLarge, run: () => uiStore.actions.setLoupe(true) },
              { label: "Rename…", shortcut: SHORTCUTS.rename, run: () => uiStore.actions.requestFocus("title") },
            ]),
        { label: "Add tag…", shortcut: SHORTCUTS.addTag, run: () => uiStore.actions.requestFocus("tag") },
        ...(actions.hasSuggestions
          ? [
              { label: "Accept suggestions", shortcut: SHORTCUTS.acceptSuggestions, run: () => actions.review(true) },
              { label: "Reject suggestions", shortcut: SHORTCUTS.rejectSuggestions, run: () => actions.review(false) },
            ]
          : []),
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

  const viewing: Command[] = view
    ? [
        ...(visible.length ? [{ label: "Present", shortcut: SHORTCUTS.present, run: present }] : []),
        {
          label: filter ? "Hide filters" : "Filter…",
          shortcut: SHORTCUTS.toggleFilters,
          run: () => void updateSearch({ filter: filter ? undefined : {} }),
        },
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

  const library: Command[] = [
    { label: "Import folder…", run: () => void importPhotos() },
    { label: "New collection", run: () => void newCollection() },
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
      run: () =>
        void navigate({ to: "/collections/$collectionId", params: { collectionId: collection.id } }),
    })),
    { label: "Go to Kit", run: () => void navigate({ to: "/kit" }) },
    { label: "AI settings", run: () => void navigate({ to: "/settings/ai" }) },
  ];

  return [
    { heading: "Selection", commands: selection },
    { heading: "View", commands: viewing },
    { heading: "AI", commands: ai },
    { heading: "Library", commands: library },
    { heading: "Go to", commands: goTo },
  ].filter((group) => group.commands.length > 0);
}
