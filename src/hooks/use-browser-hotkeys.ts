import { useHotkeys, type UseHotkeyDefinition } from "@tanstack/react-hotkeys";

import { RATING_KEYS, SHORTCUTS } from "@/lib/shortcuts";
import { selectionStore } from "@/stores/selection-store";
import { uiStore, useUi } from "@/stores/ui-store";

import { useBrowseSearch, useUpdateBrowseSearch } from "@/hooks/use-browse-search";
import { useEditTargets } from "@/hooks/use-edit-targets";
import { usePresent } from "@/hooks/use-present";
import { useSelectionActions } from "@/hooks/use-selection-actions";
import { useViewAssets } from "@/hooks/use-view-assets";

/**
 * The grid's single-key shortcuts. They yield to typing in a field, and an
 * open dialog or Present mode suspends them (each is an exclusive scope).
 */
export function useBrowserHotkeys() {
  const { visible } = useViewAssets();
  const { focused, many } = useEditTargets();
  const actions = useSelectionActions();
  const loupe = useUi((s) => s.loupe);
  const present = usePresent();
  const { filter } = useBrowseSearch();
  const updateSearch = useUpdateBrowseSearch();

  const selected = { enabled: focused !== null };

  const hotkeys: UseHotkeyDefinition[] = [
    { hotkey: SHORTCUTS.present, callback: present, options: { enabled: visible.length > 0 } },
    {
      hotkey: SHORTCUTS.toggleFilters,
      callback: () => void updateSearch({ filter: filter ? undefined : {} }),
    },
    { hotkey: SHORTCUTS.favourite, callback: actions.toggleFavourite, options: selected },
    ...RATING_KEYS.map((key) => ({
      hotkey: key,
      callback: () => actions.rate(Number(key)),
      options: selected,
    })),
    { hotkey: SHORTCUTS.acceptSuggestions, callback: () => actions.review(true), options: selected },
    { hotkey: SHORTCUTS.rejectSuggestions, callback: () => actions.review(false), options: selected },
    {
      hotkey: SHORTCUTS.addToCollection,
      callback: () => uiStore.actions.openCommandMenu("add to "),
      options: selected,
    },
    {
      hotkey: SHORTCUTS.rename,
      callback: () => uiStore.actions.requestFocus("title"),
      options: { enabled: focused !== null && !many },
    },
    { hotkey: SHORTCUTS.addTag, callback: () => uiStore.actions.requestFocus("tag"), options: selected },
    { hotkey: SHORTCUTS.openLarge, callback: () => uiStore.actions.setLoupe(true), options: selected },
    {
      hotkey: SHORTCUTS.back,
      callback: () => (loupe ? uiStore.actions.setLoupe(false) : selectionStore.actions.clear()),
      // Escape in a field belongs to the field: it undoes the edit there.
      options: { ignoreInputs: true },
    },
  ];

  useHotkeys(hotkeys);
}
