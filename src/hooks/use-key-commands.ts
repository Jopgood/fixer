import type { KeyCommand } from "@/lib/commands";
import { RATING_KEYS, SHORTCUTS } from "@/lib/shortcuts";
import { uiStore, useUi } from "@/stores/ui-store";

import { useBrowseSearch, useUpdateBrowseSearch } from "@/hooks/use-browse-search";
import { useEditTargets } from "@/hooks/use-edit-targets";
import { usePresent } from "@/hooks/use-present";
import { useSelectionActions } from "@/hooks/use-selection-actions";
import { useViewAssets } from "@/hooks/use-view-assets";
import { useZoomCommands } from "@/hooks/use-zoom-commands";

/** The grid's key-bound commands: registered as hotkeys and listed in ⌘K from this one list. */
export function useKeyCommands(): { selection: KeyCommand[]; viewing: KeyCommand[] } {
  const { view, visible } = useViewAssets();
  const { focused, many } = useEditTargets();
  const actions = useSelectionActions();
  const loupe = useUi((s) => s.loupe);
  const { filter } = useBrowseSearch();
  const updateSearch = useUpdateBrowseSearch();
  const present = usePresent();
  const selected = focused !== null;
  const zoom = useZoomCommands(selected && loupe);

  const ratings = RATING_KEYS.map((key, stars): KeyCommand => ({
    label: stars ? `Rate ${"★".repeat(stars)}` : "Clear rating",
    shortcut: key,
    run: () => actions.rate(stars),
    enabled: selected,
  }));

  const selection: KeyCommand[] = [
    {
      label: actions.allFavourite ? "Remove from favourites" : "Add to favourites",
      shortcut: SHORTCUTS.favourite,
      run: actions.toggleFavourite,
      enabled: selected,
    },
    ...ratings,
    {
      label: "Open large",
      shortcut: SHORTCUTS.openLarge,
      run: () => uiStore.actions.setLoupe(true),
      enabled: selected && !loupe,
    },
    {
      label: "Rename…",
      shortcut: SHORTCUTS.rename,
      run: () => uiStore.actions.requestFocus("title"),
      enabled: selected && !many,
    },
    {
      label: "Add tag…",
      shortcut: SHORTCUTS.addTag,
      run: () => uiStore.actions.requestFocus("tag"),
      enabled: selected,
    },
    {
      label: "Accept suggestions",
      shortcut: SHORTCUTS.acceptSuggestions,
      run: () => actions.review(true),
      enabled: actions.hasSuggestions,
    },
    {
      label: "Reject suggestions",
      shortcut: SHORTCUTS.rejectSuggestions,
      run: () => actions.review(false),
      enabled: actions.hasSuggestions,
    },
  ];

  const viewing: KeyCommand[] = [
    {
      label: "Present",
      shortcut: SHORTCUTS.present,
      run: present,
      enabled: view !== null && visible.length > 0,
    },
    {
      label: "Search…",
      shortcut: SHORTCUTS.search,
      run: () => uiStore.actions.requestFocus("search"),
      enabled: view !== null,
    },
    {
      label: filter ? "Hide filters" : "Filter…",
      shortcut: SHORTCUTS.toggleFilters,
      run: () => void updateSearch({ filter: filter ? undefined : {} }),
      enabled: view !== null,
    },
    ...zoom,
  ];

  return { selection, viewing };
}
