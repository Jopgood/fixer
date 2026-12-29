import { beforeEach, describe, expect, it } from "vitest";

import { selectionStore } from "@/stores/selection-store";

const { actions } = selectionStore;
const picked = () => [...selectionStore.state.pickedIds];
const order = [10, 11, 12, 13, 14];

describe("selectionStore", () => {
  beforeEach(() => actions.clear());

  it("focusing one sets the anchor and drops other picks", () => {
    actions.selectAll(order);
    actions.focus(12);
    expect(selectionStore.state).toMatchObject({ focusedId: 12, anchorId: 12 });
    expect(picked()).toEqual([]);
  });

  it("⇧-click picks the range from the anchor in grid order, either way", () => {
    actions.focus(12);
    actions.extendTo(14, order);
    expect(picked()).toEqual([12, 13, 14]);
    actions.extendTo(10, order);
    expect(picked()).toEqual([10, 11, 12]);
    expect(selectionStore.state.focusedId).toBe(10);
  });

  it("⌘-click starts from the focused photo and toggles", () => {
    actions.focus(10);
    actions.toggle(12);
    expect(picked()).toEqual([10, 12]);
    actions.toggle(10);
    expect(picked()).toEqual([12]);
  });

  it("⌘-click on a picked photo moves focus to one still picked", () => {
    actions.focus(10);
    actions.toggle(12);
    actions.toggle(12);
    expect(selectionStore.state).toMatchObject({ focusedId: 10, anchorId: 10 });
    actions.toggle(10);
    expect(selectionStore.state.focusedId).toBeNull();
  });

  it("select all keeps focus, or focuses the first", () => {
    actions.selectAll(order);
    expect(selectionStore.state.focusedId).toBe(10);
    expect(picked()).toEqual(order);
  });

  it("a right-click on a picked photo keeps the others picked", () => {
    actions.selectAll(order);
    actions.focusForMenu(12);
    expect(selectionStore.state.focusedId).toBe(12);
    expect(picked()).toEqual(order);
  });

  it("a right-click outside the picked photos selects just that one", () => {
    actions.focus(10);
    actions.toggle(12);
    actions.focusForMenu(14);
    expect(selectionStore.state).toMatchObject({ focusedId: 14, anchorId: 14 });
    expect(picked()).toEqual([]);
  });

  it("ticking leaves the focus and the other ticks as they are", () => {
    actions.focus(10);
    actions.tick([12, 13], true);
    actions.tick([12], false);
    expect(selectionStore.state.focusedId).toBe(10);
    expect(picked()).toEqual([13]);
  });

  it("⇧-click on a tick box adds the range to what's ticked", () => {
    actions.tick([10], true);
    actions.tick([14], true);
    actions.tickTo(12, order);
    expect(picked().sort()).toEqual([10, 12, 13, 14]);
  });

  it("⇧-click with the last one ticked out of sight ticks just that one", () => {
    actions.tick([10], true);
    actions.tickTo(12, [11, 12]);
    expect(picked()).toEqual([10, 12]);
  });
});
