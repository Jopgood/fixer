import { describe, expect, it } from "vitest";

import { browseSearchSchema } from "@/lib/browse-search";
import {
  applyFilter,
  conditionLabel,
  filterOptions,
  filterValueLabel,
  flipCondition,
  offeredProperties,
  onlyValue,
  toggleValue,
  typedDateOptions,
  withEdited,
  type Condition,
  type FilterProperty,
  type RollsById,
} from "@/lib/filters";
import { makeAsset, makeRoll } from "@/test/fixtures";

const roll = makeRoll({ id: "r1", stock: "Kodak Portra 400", camera: "Nikon FM2", lens: "50mm" });
const rolls: RollsById = new Map([[roll.id, roll]]);

const frame = makeAsset({
  id: 1,
  rollId: "r1",
  shotDate: "2026-08",
  tags: ["dusk", "Places|US|Boston"],
  rating: 4,
});
const override = makeAsset({ id: 2, rollId: "r1", setCamera: "Leica M6", shotDate: "2026-09-02" });
const digital = makeAsset({ id: 3, camera: "Sony A7 IV", shotDate: "2025-12-31", collections: ["c1"] });
const all = [frame, override, digital];
const names = new Map([["c1", "Prints"]]);

const ids = (assets: { id: number }[]) => assets.map((asset) => asset.id);
const matching = (property: FilterProperty, values: string[], not?: boolean) =>
  ids(applyFilter(all, [{ property, values, not }], rolls));

describe("onlyValue", () => {
  const rating = { property: "rating", values: ["4"] } as const satisfies Condition;

  it("adds a condition, or replaces the property's own", () => {
    const dusk = { property: "tag", values: ["dusk"] };
    expect(onlyValue([rating], "tag", "dusk")).toEqual([rating, dusk]);
    expect(
      onlyValue([{ property: "tag", values: ["dusk", "sea"], not: true }, rating], "tag", "dusk"),
    ).toEqual([dusk, rating]);
  });
});

describe("applyFilter", () => {
  it("lets everything through when empty", () => {
    expect(ids(applyFilter(all, [], rolls))).toEqual([1, 2, 3]);
  });

  it("takes stock, camera and lens from the roll unless the frame says otherwise", () => {
    expect(matching("stock", ["Kodak Portra 400"])).toEqual([1, 2]);
    expect(matching("camera", ["Nikon FM2"])).toEqual([1]);
    expect(matching("camera", ["Leica M6"])).toEqual([2]);
    expect(matching("lens", ["50mm"])).toEqual([1, 2]);
  });

  it("matches any of several values, or none of them", () => {
    expect(matching("camera", ["Leica M6", "Sony A7 IV"])).toEqual([2, 3]);
    expect(matching("camera", ["Leica M6", "Sony A7 IV"], true)).toEqual([1]);
    expect(matching("place", ["Places|US"], true)).toEqual([2, 3]);
  });

  it("matches parent places, collections, rolls and a minimum rating", () => {
    expect(matching("place", ["Places|US"])).toEqual([1]);
    expect(matching("collection", ["c1"])).toEqual([3]);
    expect(matching("roll", ["r1"])).toEqual([1, 2]);
    expect(matching("rating", ["3"])).toEqual([1]);
  });

  it("needs every condition to match", () => {
    const filter: Condition[] = [
      { property: "roll", values: ["r1"] },
      { property: "date", values: ["2026-09"] },
    ];
    expect(ids(applyFilter(all, filter, rolls))).toEqual([2]);
  });

  it("compares partial dates by the precision each side has", () => {
    expect(matching("date", ["2025-12", "2026-08"])).toEqual([1, 3]);
    expect(matching("date", ["from:2026"])).toEqual([1, 2]);
    // A date vaguer than the filter (`2026-08` against the 15th) doesn't count as inside it.
    expect(matching("date", ["from:2026-08-15"])).toEqual([2]);
    expect(matching("date", ["to:2026-08"])).toEqual([1, 3]);
    expect(matching("date", ["from:2026-09", "to:2026-09"])).toEqual([2]);
  });

  it("leaves out photos with no date once a date is set", () => {
    const undated = makeAsset({ id: 4 });
    expect(applyFilter([undated], [{ property: "date", values: ["from:2020"] }], rolls)).toEqual([]);
  });
});

describe("toggleValue", () => {
  it("adds and removes values, and the condition with its last one", () => {
    const one = toggleValue([], "tag", "dusk");
    const two = toggleValue(one, "tag", "sea");
    expect(two).toEqual([{ property: "tag", values: ["dusk", "sea"] }]);
    expect(toggleValue(toggleValue(two, "tag", "dusk"), "tag", "sea")).toEqual([]);
  });

  it("keeps a chip's place and its is not while its only value is swapped", () => {
    const tag: Condition = { property: "tag", values: ["dusk"], not: true };
    const lens: Condition = { property: "lens", values: ["50mm"] };
    const edited = { condition: tag, index: 0 };
    const emptied = toggleValue(withEdited([tag, lens], edited), "tag", "dusk");
    expect(emptied).toEqual([lens]);
    expect(withEdited(emptied, edited)).toEqual([{ ...tag, values: [] }, lens]);
    expect(toggleValue(withEdited(emptied, edited), "tag", "sea")).toEqual([
      { ...tag, values: ["sea"] },
      lens,
    ]);
  });

  it("keeps one minimum rating", () => {
    expect(toggleValue([{ property: "rating", values: ["3"] }], "rating", "4")).toEqual([
      { property: "rating", values: ["4"] },
    ]);
  });

  it("holds either months or one range", () => {
    const from = toggleValue([{ property: "date", values: ["2026-08"], not: true }], "date", "from:2026-08");
    expect(from).toEqual([{ property: "date", values: ["from:2026-08"] }]);
    const range = toggleValue(from, "date", "to:2026-09");
    expect(range).toEqual([{ property: "date", values: ["from:2026-08", "to:2026-09"] }]);
    expect(toggleValue(range, "date", "from:2026-07")[0]?.values).toEqual(["to:2026-09", "from:2026-07"]);
    expect(toggleValue(range, "date", "2026-08")[0]?.values).toEqual(["2026-08"]);
  });

  it("flips between is and is not", () => {
    const not = flipCondition([{ property: "tag", values: ["dusk"] }], "tag");
    expect(not).toEqual([{ property: "tag", values: ["dusk"], not: true }]);
    expect(flipCondition(not, "tag")).toEqual([{ property: "tag", values: ["dusk"] }]);
  });
});

describe("filterOptions", () => {
  it("offers what the photos have, newest month first", () => {
    expect(filterOptions(all, all, [], "date", rolls, names)).toEqual([
      { value: "2026-09", label: "Sep 2026", count: 1 },
      { value: "2026-08", label: "Aug 2026", count: 1 },
      { value: "2025-12", label: "Dec 2025", count: 1 },
    ]);
    expect(filterOptions(all, all, [], "place", rolls, names).map((o) => o.value)).toEqual([
      "Places|US",
      "Places|US|Boston",
    ]);
    expect(filterOptions(all, all, [], "rating", rolls, names).map((o) => o.value)).toEqual([
      "4",
      "3",
      "2",
      "1",
    ]);
  });

  it("counts alongside the other filters, not its own", () => {
    const filter: Condition[] = [
      { property: "roll", values: ["r1"] },
      { property: "camera", values: ["Leica M6"] },
    ];
    expect(filterOptions(all, all, filter, "camera", rolls, names)).toEqual([
      { value: "Leica M6", label: "Leica M6", count: 1 },
      { value: "Nikon FM2", label: "Nikon FM2", count: 1 },
      { value: "Sony A7 IV", label: "Sony A7 IV", count: 0 },
    ]);
  });

  it("sorts collections and rolls by name, whatever their ids and case", () => {
    const photos = [makeAsset({ id: 5, collections: ["aa", "mm", "zz"] }), makeAsset({ id: 6 })];
    const called = new Map([
      ["aa", "Zulu"],
      ["mm", "beach"],
      ["zz", "Alpha"],
    ]);
    const options = filterOptions(photos, photos, [], "collection", rolls, called);
    expect(options.map((o) => o.label)).toEqual(["Alpha", "beach", "Zulu"]);
  });

  it("counts for a year every photo that choosing it shows", () => {
    const dated = ["2026", "2026-08-01", "2026-09-01", "2025-01-01"].map((shotDate, id) =>
      makeAsset({ id, shotDate }),
    );
    const options = filterOptions(dated, dated, [], "date", rolls, names);
    expect(options.map((o) => [o.value, o.count])).toEqual([
      ["2026-09", 1],
      ["2026-08", 1],
      ["2026", 3],
      ["2025-01", 1],
    ]);
  });

  it("leaves out a value every photo shares", () => {
    expect(filterOptions([frame, override], [frame, override], [], "stock", rolls, names)).toEqual([]);
  });
});

describe("offeredProperties", () => {
  it("offers only what tells the photos apart", () => {
    expect(offeredProperties([frame, override], [], rolls)).toEqual([
      "tag",
      "place",
      "rating",
      "date",
      "camera",
    ]);
  });

  it("ignores the order of tags", () => {
    const photos = [makeAsset({ id: 5, tags: ["a", "b"] }), makeAsset({ id: 6, tags: ["b", "a"] })];
    expect(offeredProperties(photos, [], rolls)).toEqual([]);
  });

  it("keeps a property that is already filtering", () => {
    expect(offeredProperties([frame], [{ property: "stock", values: ["x"] }], rolls)).toEqual(["stock"]);
  });
});

describe("labels", () => {
  it("reads naturally", () => {
    expect(filterValueLabel("place", "Places|US|Boston", names)).toBe("US › Boston");
    expect(filterValueLabel("collection", "c1", names)).toBe("Prints");
    expect(filterValueLabel("rating", "4", names)).toBe("4★ and up");
    expect(filterValueLabel("date", "from:2026-08", names)).toBe("From Aug 2026");
  });

  it("words a chip", () => {
    const chip = (condition: Condition) => conditionLabel(condition, new Map());
    expect(chip({ property: "tag", values: ["dusk"] })).toEqual({ operator: "is", value: "dusk" });
    expect(chip({ property: "tag", values: ["dusk", "sea"], not: true })).toEqual({
      operator: "is none of",
      value: "dusk, sea",
    });
    expect(chip({ property: "date", values: ["to:2026-09", "from:2026-08"] })).toEqual({
      operator: null,
      value: "From Aug 2026 until Sep 2026",
    });
  });

  it("reads a typed date as either end of a range", () => {
    expect(typedDateOptions("2026-08", all, [], rolls, names)).toEqual([
      { value: "from:2026-08", label: "From Aug 2026", count: 2 },
      { value: "to:2026-08", label: "Until Aug 2026", count: 2 },
    ]);
    expect(typedDateOptions("2026-13", all, [], rolls, names)).toEqual([]);
    expect(typedDateOptions("aug", all, [], rolls, names)).toEqual([]);
  });
});

describe("in the URL", () => {
  it("drops a filter it can't read instead of failing", () => {
    expect(browseSearchSchema.parse({ filter: { stock: "Portra" } }).filter).toBeUndefined();
  });
});
