import type { KeyCommand } from "@/lib/commands";
import { RATING_KEYS, SHORTCUTS } from "@/lib/shortcuts";
import { uiStore, useUi } from "@/stores/ui-store";

import { useDetailPanel } from "@/hooks/use-detail-panel";
import { useEditTargets } from "@/hooks/use-edit-targets";
import { useMovePhotos } from "@/hooks/use-move-photos";
import { usePresent } from "@/hooks/use-present";
import { useSelectionActions } from "@/hooks/use-selection-actions";
import { useViewAssets } from "@/hooks/use-view-assets";
import { useZoomCommands } from "@/hooks/use-zoom-commands";

/** The grid's key-bound commands: hotkeys, ⌘K and the photo menu all take them from here. */
export function useKeyCommands() {
  const { view, visible } = useViewAssets();
  const { focused, many } = useEditTargets();
  const actions = useSelectionActions();
  const { remove } = useMovePhotos();
  const loupe = useUi((s) => s.loupe);
  const present = usePresent();
  const details = useDetailPanel();
  const selected = focused !== null;
  const inLibrary = view !== null && view.kind !== "deleted";
  /** A saved view's filters can only be reached while it is edited. */
  const withFilters = (open: () => void) => () => {
    if (view?.kind === "saved") uiStore.actions.editView(uiStore.state.viewDraft ?? {});
    open();
  };
  const zoom = useZoomCommands(selected && loupe);

  const ratings = RATING_KEYS.map((key, stars): KeyCommand => ({
    label: stars ? `Rate ${"★".repeat(stars)}` : "Clear rating",
    shortcut: key,
    run: () => actions.rate(stars),
    enabled: selected,
  }));

  const photo = {
    favourite: {
      label: actions.allFavourite ? "Remove from favourites" : "Favourite",
      shortcut: SHORTCUTS.favourite,
      run: actions.toggleFavourite,
      enabled: selected,
    },
    openLarge: {
      label: "Open large",
      shortcut: SHORTCUTS.openLarge,
      run: () => uiStore.actions.setLoupe(true),
      enabled: selected && !loupe,
    },
    rename: {
      label: "Rename…",
      shortcut: SHORTCUTS.rename,
      run: () => uiStore.actions.requestFocus("title"),
      enabled: selected && !many,
    },
    addTag: {
      label: "Add tag…",
      shortcut: SHORTCUTS.addTag,
      run: () => uiStore.actions.requestFocus("tag"),
      enabled: selected,
    },
    accept: {
      label: "Accept suggestions",
      shortcut: SHORTCUTS.acceptSuggestions,
      run: () => actions.review(true),
      enabled: actions.hasSuggestions,
    },
    reject: {
      label: "Reject suggestions",
      shortcut: SHORTCUTS.rejectSuggestions,
      run: () => actions.review(false),
      enabled: actions.hasSuggestions,
    },
    delete: { label: "Delete", shortcut: SHORTCUTS.delete, run: remove, enabled: selected },
  } satisfies Record<string, KeyCommand>;
  const selection: KeyCommand[] = [
    photo.favourite,
    ...ratings,
    photo.openLarge,
    photo.rename,
    photo.addTag,
    photo.accept,
    photo.reject,
  ];

  const viewing: KeyCommand[] = [
    {
      label: "Present",
      shortcut: SHORTCUTS.present,
      run: present,
      enabled: inLibrary && visible.length > 0,
    },
    {
      label: "Search…",
      shortcut: SHORTCUTS.search,
      run: withFilters(uiStore.actions.openSearch),
      enabled: inLibrary,
    },
    {
      label: "Filter…",
      shortcut: SHORTCUTS.filter,
      run: withFilters(() => uiStore.actions.setFilterMenuOpen(true)),
      enabled: inLibrary,
    },
    {
      label: details.label,
      shortcut: SHORTCUTS.toggleDetails,
      run: details.toggle,
      enabled: inLibrary,
    },
    ...zoom,
  ];

  return { selection, viewing, photo, ratings, zoomToFit: zoom[2] };
}
