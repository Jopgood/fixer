import { createStore, useSelector } from "@tanstack/react-store";

import type { SuggestEstimate } from "@/lib/api/suggestions";

/** Fields a shortcut or command can send the cursor to. */
export type FocusTarget = "title" | "tag" | "collection-name";

export type UiState = {
  /** The focused photo is shown large in place of the grid. */
  loupe: boolean;
  commandMenu: { open: boolean; query: string };
  /** Present mode's slideshow: photo ids in order, and where to start. */
  presenting: { ids: number[]; startIndex: number } | null;
  /** Waiting for the person to confirm sending frames to Claude. */
  suggestRequest: { ids: number[]; again: boolean; estimate: SuggestEstimate } | null;
  /**
   * A field to focus as soon as it is on screen. A request rather than a
   * call, because the field may not exist yet (a new collection's name).
   */
  focusRequest: FocusTarget | null;
};

const initialUi: UiState = {
  loupe: false,
  commandMenu: { open: false, query: "" },
  presenting: null,
  suggestRequest: null,
  focusRequest: null,
};

/** Overlays and modes the whole vault window shares. */
export const uiStore = createStore(initialUi, ({ setState }) => ({
  setLoupe: (loupe: boolean) => setState((s) => ({ ...s, loupe })),
  openCommandMenu: (query = "") => setState((s) => ({ ...s, commandMenu: { open: true, query } })),
  closeCommandMenu: () => setState((s) => ({ ...s, commandMenu: { open: false, query: "" } })),
  present: (ids: number[], startIndex: number) =>
    setState((s) => ({ ...s, presenting: { ids, startIndex } })),
  stopPresenting: () => setState((s) => ({ ...s, presenting: null })),
  askToSuggest: (request: NonNullable<UiState["suggestRequest"]>) =>
    setState((s) => ({ ...s, suggestRequest: request })),
  dismissSuggestRequest: () => setState((s) => ({ ...s, suggestRequest: null })),
  requestFocus: (target: FocusTarget) => setState((s) => ({ ...s, focusRequest: target })),
  clearFocusRequest: () => setState((s) => ({ ...s, focusRequest: null })),
  reset: () => setState(() => initialUi),
}));

export function useUi<T>(select: (state: UiState) => T): T {
  return useSelector(uiStore, select);
}
