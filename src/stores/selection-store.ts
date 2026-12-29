import { createStore, useSelector } from "@tanstack/react-store";

type SelectionState = {
  /** The photo in focus: the panel shows it and arrow keys move from it. */
  focusedId: number | null;
  /** Extra photos picked with ⇧-click, ⌘-click or ⌘A. Edits go to all of them. */
  pickedIds: ReadonlySet<number>;
  /** Where a ⇧-click range starts. */
  anchorId: number | null;
};

const NONE: ReadonlySet<number> = new Set();

const initialSelection: SelectionState = { focusedId: null, pickedIds: NONE, anchorId: null };

/** Everything from the anchor to `id`, whichever comes first; just `id` without an anchor in the list. */
function rangeTo(id: number, anchorId: number | null, orderedIds: readonly number[]): readonly number[] {
  const from = orderedIds.indexOf(anchorId ?? id);
  const to = orderedIds.indexOf(id);
  return from < 0 ? [id] : orderedIds.slice(Math.min(from, to), Math.max(from, to) + 1);
}

/**
 * The grid's selection, by photo id. Ids rather than positions, so a
 * selection survives sorting, filtering and photos arriving.
 */
export const selectionStore = createStore(initialSelection, ({ setState }) => ({
  clear: () => setState(() => initialSelection),

  /** A plain click or an arrow key: just this one. */
  focus: (id: number) => setState(() => ({ focusedId: id, pickedIds: NONE, anchorId: id })),

  /** A right-click: keeps the picked photos when it lands on one, so its menu acts on them all. */
  focusForMenu: (id: number) =>
    setState((state) =>
      state.pickedIds.size > 1 && state.pickedIds.has(id)
        ? { ...state, focusedId: id }
        : { focusedId: id, pickedIds: NONE, anchorId: id },
    ),

  /** ⌘-click: add or remove one, keeping the rest. */
  toggle: (id: number) =>
    setState(({ focusedId, pickedIds }) => {
      const next = new Set(pickedIds.size ? pickedIds : focusedId !== null ? [focusedId] : []);
      const removed = next.delete(id);
      if (!removed) next.add(id);
      // Focus can't stay on a photo taken off: a photo in focus is acted on.
      const focused = removed ? ([...next].at(-1) ?? null) : id;
      return { focusedId: focused, pickedIds: next, anchorId: focused };
    }),

  /** ⇧-click: everything between the anchor and this one, in grid order. */
  extendTo: (id: number, orderedIds: readonly number[]) =>
    setState(({ anchorId }) => ({
      focusedId: id,
      pickedIds: new Set(rangeTo(id, anchorId, orderedIds)),
      anchorId,
    })),

  /** Tick boxes: ticks or unticks these, leaving the others and the focus as they are. */
  tick: (ids: readonly number[], ticked: boolean) =>
    setState((state) => {
      const pickedIds = new Set(state.pickedIds);
      for (const id of ids) {
        if (ticked) pickedIds.add(id);
        else pickedIds.delete(id);
      }
      return { ...state, pickedIds, anchorId: ids.at(-1) ?? null };
    }),

  /** ⇧-click on a tick box: ticks everything between the anchor and this one as well. */
  tickTo: (id: number, orderedIds: readonly number[]) =>
    setState((state) => ({
      ...state,
      pickedIds: new Set([...state.pickedIds, ...rangeTo(id, state.anchorId, orderedIds)]),
      anchorId: id,
    })),

  untickAll: () => setState((state) => ({ ...state, pickedIds: NONE })),

  /** ⌘A: every photo in view. */
  selectAll: (orderedIds: readonly number[]) =>
    setState(({ focusedId, anchorId }) => ({
      focusedId: focusedId ?? orderedIds[0] ?? null,
      pickedIds: new Set(orderedIds),
      anchorId,
    })),
}));

export function useSelection<T>(select: (state: SelectionState) => T): T {
  return useSelector(selectionStore, select);
}

/** For one tile: re-renders only when that tile's own state changes. */
export function useIsSelected(id: number): boolean {
  return useSelection((s) => s.focusedId === id || s.pickedIds.has(id));
}

/** Whether its box is ticked, which leaves out a photo that's only in focus. */
export function useIsTicked(id: number): boolean {
  return useSelection((s) => s.pickedIds.has(id));
}
