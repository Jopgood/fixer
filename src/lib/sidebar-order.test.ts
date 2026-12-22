import { describe, expect, it } from "vitest";

import { arrange, dropIndex, moveItem } from "@/lib/sidebar-order";

const items = (...ids: string[]) => ids.map((id) => ({ id }));

describe("sidebar order", () => {
  it("keeps the default order until something is saved", () => {
    expect(arrange(items("a", "b", "c"), [])).toEqual(items("a", "b", "c"));
  });

  it("puts new items first and skips missing ones", () => {
    expect(arrange(items("new1", "new2", "a", "b"), ["b", "gone", "a"])).toEqual(
      items("new1", "new2", "b", "a"),
    );
  });

  it("moves an item down and up", () => {
    expect(moveItem([], ["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(moveItem([], ["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveItem(["c", "a", "b"], ["c", "a", "b"], 2, 0)).toEqual(["b", "c", "a"]);
  });

  it("keeps the place of saved items that aren't shown", () => {
    expect(moveItem(["a", "hidden", "b", "c"], ["a", "b", "c"], 2, 1)).toEqual(["a", "hidden", "c", "b"]);
    expect(moveItem(["a", "hidden"], ["new", "a"], 0, 1)).toEqual(["a", "new", "hidden"]);
  });

  it("finds the slot under the dragged row", () => {
    const rows = [0, 30, 60].map((top) => ({ top, bottom: top + 28 }));
    expect(dropIndex(rows, 0, 14)).toBe(0);
    expect(dropIndex(rows, 0, 31)).toBe(1);
    expect(dropIndex(rows, 0, 500)).toBe(2);
    expect(dropIndex(rows, 2, 57)).toBe(1);
    expect(dropIndex(rows, 2, -50)).toBe(0);
  });
});
