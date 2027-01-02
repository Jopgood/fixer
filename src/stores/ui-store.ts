import { createStore, useSelector } from "@tanstack/react-store";

import type { LinkedPhotos, Links } from "@/lib/api/sources";
import type { SuggestEstimate } from "@/lib/api/suggestions";
import type { BrowseSearch } from "@/lib/browse-search";
import type { DetailField } from "@/lib/detail-fields";
import type { EditedCondition } from "@/lib/filters";
import type { SavedView } from "@/lib/saved-views";
import { FIT, zoomBy, type Zoom } from "@/lib/zoom";

/** Fields a shortcut or command can send the cursor to. */
export type FocusTarget = "title" | "tag" | "collection-name" | "source-name" | "search" | DetailField;

type UiState = {
  /** The focused photo is shown large in place of the grid. */
  loupe: boolean;
  /** How far the photo in the loupe or Present mode is zoomed; back to fit for each new photo. */
  zoom: Zoom;
  commandMenu: { open: boolean; query: string };
  /** Present mode's slideshow: photo ids in order, and where to start. */
  presenting: { ids: number[]; startIndex: number } | null;
  /** Waiting for the person to confirm sending photos to Claude. */
  suggestRequest: { ids: number[]; again: boolean; estimate: SuggestEstimate } | null;
  /** Photos waiting for the person to confirm that they go to the Mac's Trash. */
  deleteForGoodRequest: number[] | null;
  /** The review waiting for the person to confirm finishing it with photos undecided. */
  finishReviewRequest: string | null;
  /** The folder waiting for the person to say whether its photos are copied or linked. */
  addSourceRequest: { path: string; wasLinked: boolean } | null;
  /** The source waiting for the person to confirm taking it out of Fixer. */
  disconnectRequest: string | null;
  /** The source waiting for the person to confirm replacing the vault's copies of its photos. */
  replaceCopiesRequest: string | null;
  /** Linked photos waiting for the person to confirm copying them into the vault. */
  copyLinksRequest: { photos: LinkedPhotos; links: Links } | null;
  /** The linked photo waiting for the person to confirm deleting its original. */
  deleteOriginalRequest: number | null;
  /** The view waiting for the person to name it: a new one has no id yet. */
  nameViewRequest: SavedView | null;
  /** The open saved view is being edited. Its filters are in the URL; `name` is set once it is typed in. */
  viewDraft: { name?: string } | null;
  /** All photos' filters and search as last left, to go back to. */
  allPhotosSearch: BrowseSearch;
  /**
   * A field to focus as soon as it is on screen. A request rather than a
   * call, because the field may not exist yet (a new collection's name).
   */
  focusRequest: FocusTarget | null;
  /** A photo to open the menu on, once the grid has scrolled to it. */
  photoMenuRequest: number | null;
  /** The search field stands in for the quick filters. */
  searchOpen: boolean;
  filterMenuOpen: boolean;
  updateOpen: boolean;
  /** The filter chip whose values are open. */
  editedFilter: EditedCondition | null;
  /** Kept between launches, unlike the rest. */
  detailOpen: boolean;
};

const DETAIL_OPEN_KEY = "detail-open";

const initialUi: UiState = {
  loupe: false,
  zoom: FIT,
  commandMenu: { open: false, query: "" },
  presenting: null,
  suggestRequest: null,
  deleteForGoodRequest: null,
  finishReviewRequest: null,
  addSourceRequest: null,
  disconnectRequest: null,
  replaceCopiesRequest: null,
  copyLinksRequest: null,
  deleteOriginalRequest: null,
  nameViewRequest: null,
  viewDraft: null,
  allPhotosSearch: {},
  focusRequest: null,
  photoMenuRequest: null,
  searchOpen: false,
  filterMenuOpen: false,
  updateOpen: false,
  editedFilter: null,
  detailOpen: localStorage.getItem(DETAIL_OPEN_KEY) !== "false",
};

export const uiStore = createStore(initialUi, ({ setState }) => ({
  setLoupe: (loupe: boolean) => setState((s) => ({ ...s, loupe, zoom: FIT })),
  setZoom: (zoom: Zoom) => setState((s) => ({ ...s, zoom })),
  zoomBy: (factor: number) => setState((s) => ({ ...s, zoom: zoomBy(s.zoom, factor) })),
  resetZoom: () => setState((s) => ({ ...s, zoom: FIT })),
  openCommandMenu: (query = "") => setState((s) => ({ ...s, commandMenu: { open: true, query } })),
  closeCommandMenu: () => setState((s) => ({ ...s, commandMenu: { open: false, query: "" } })),
  present: (ids: number[], startIndex: number) =>
    setState((s) => ({
      ...s,
      presenting: { ids, startIndex },
      zoom: FIT,
      filterMenuOpen: false,
      editedFilter: null,
    })),
  stopPresenting: () => setState((s) => ({ ...s, presenting: null, zoom: FIT })),
  askToSuggest: (request: NonNullable<UiState["suggestRequest"]>) =>
    setState((s) => ({ ...s, suggestRequest: request })),
  dismissSuggestRequest: () => setState((s) => ({ ...s, suggestRequest: null })),
  askToDeleteForGood: (ids: number[]) => setState((s) => ({ ...s, deleteForGoodRequest: ids })),
  dismissDeleteForGood: () => setState((s) => ({ ...s, deleteForGoodRequest: null })),
  askToFinishReview: (id: string) => setState((s) => ({ ...s, finishReviewRequest: id })),
  dismissFinishReview: () => setState((s) => ({ ...s, finishReviewRequest: null })),
  askToAddSource: (addSourceRequest: { path: string; wasLinked: boolean }) =>
    setState((s) => ({ ...s, addSourceRequest })),
  dismissAddSource: () => setState((s) => ({ ...s, addSourceRequest: null })),
  askToDisconnect: (sourceId: string) => setState((s) => ({ ...s, disconnectRequest: sourceId })),
  dismissDisconnect: () => setState((s) => ({ ...s, disconnectRequest: null })),
  askToReplaceCopies: (sourceId: string) => setState((s) => ({ ...s, replaceCopiesRequest: sourceId })),
  dismissReplaceCopies: () => setState((s) => ({ ...s, replaceCopiesRequest: null })),
  askToCopyLinks: (copyLinksRequest: NonNullable<UiState["copyLinksRequest"]>) =>
    setState((s) => ({ ...s, copyLinksRequest })),
  dismissCopyLinks: () => setState((s) => ({ ...s, copyLinksRequest: null })),
  askToDeleteOriginal: (id: number) => setState((s) => ({ ...s, deleteOriginalRequest: id })),
  dismissDeleteOriginal: () => setState((s) => ({ ...s, deleteOriginalRequest: null })),
  askToNameView: (view: SavedView) => setState((s) => ({ ...s, nameViewRequest: view })),
  dismissNameView: () => setState((s) => ({ ...s, nameViewRequest: null })),
  /** Carries on with an edit already under way. */
  editView: () => setState((s) => ({ ...s, viewDraft: s.viewDraft ?? {} })),
  nameEditedView: (name: string) => setState((s) => ({ ...s, viewDraft: { name } })),
  /** Put away the search field, the filter menu and the saved view being edited. */
  closeFilters: () =>
    setState((s) => ({
      ...s,
      viewDraft: null,
      searchOpen: false,
      filterMenuOpen: false,
      editedFilter: null,
    })),
  rememberAllPhotos: (allPhotosSearch: BrowseSearch) => setState((s) => ({ ...s, allPhotosSearch })),
  /** For the detail panel's fields, so it opens the panel. */
  requestFocus: (target: Exclude<FocusTarget, "search" | "source-name">) =>
    setState((s) => ({ ...s, focusRequest: target, detailOpen: true })),
  nameSource: () => setState((s) => ({ ...s, focusRequest: "source-name" })),
  openSearch: () =>
    setState((s) => ({ ...s, searchOpen: true, filterMenuOpen: false, focusRequest: "search" })),
  closeSearch: () => setState((s) => ({ ...s, searchOpen: false })),
  setFilterMenuOpen: (filterMenuOpen: boolean) => setState((s) => ({ ...s, filterMenuOpen })),
  setUpdateOpen: (updateOpen: boolean) => setState((s) => ({ ...s, updateOpen })),
  editFilter: (editedFilter: EditedCondition | null) => setState((s) => ({ ...s, editedFilter })),
  setDetailOpen: (detailOpen: boolean) => setState((s) => ({ ...s, detailOpen })),
  clearFocusRequest: () => setState((s) => ({ ...s, focusRequest: null })),
  requestPhotoMenu: (id: number) => setState((s) => ({ ...s, photoMenuRequest: id })),
  clearPhotoMenuRequest: () => setState((s) => ({ ...s, photoMenuRequest: null })),
  reset: () => setState((s) => ({ ...initialUi, detailOpen: s.detailOpen })),
}));

uiStore.subscribe(({ detailOpen }) => localStorage.setItem(DETAIL_OPEN_KEY, String(detailOpen)));

export function useUi<T>(select: (state: UiState) => T): T {
  return useSelector(uiStore, select);
}
