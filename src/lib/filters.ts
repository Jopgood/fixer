import { z } from "zod";

import type { Asset } from "@/lib/api/assets";
import { isPartialDate } from "@/lib/dates";
import { PROPERTY_LABELS } from "@/lib/filter-properties";
import { formatDate } from "@/lib/format";
import { isPlace, tagLabel, tagWithAncestors } from "@/lib/tags";
import { folderOf } from "@/lib/views";

/** What photos can be filtered by, in the order the filter menu lists them. */
export const FILTER_PROPERTIES = [
  "tag",
  "place",
  "collection",
  "import",
  "rating",
  "date",
  "stock",
  "camera",
  "lens",
] as const;
export type FilterProperty = (typeof FILTER_PROPERTIES)[number];

const SOURCE = "source:";

/** The value that matches photos with nothing set for a property. */
export const NONE = "";

/**
 * One filter chip: the property has any of `values`, or none of them with `not`.
 * A rating is a single minimum. A date is any of several partial dates
 * (`2026-08`), or a range of `from:2026-08` and `to:2026-09`. An import is its
 * folder in the vault, or `source:` and the id of the source it's linked from.
 */
const conditionSchema = z.object({
  property: z.enum(FILTER_PROPERTIES),
  values: z.array(z.string()).min(1),
  not: z.boolean().optional(),
});
export type Condition = z.infer<typeof conditionSchema>;

/** At most one condition per property, in the order they were added. */
export const filterSchema = z.array(conditionSchema);
export type Filter = z.infer<typeof filterSchema>;

/** A photo's facts as the filters see them: what a person set, or else what the file says. */
export function filterFacts(asset: Asset) {
  return {
    stock: asset.stock ?? "",
    camera: asset.setCamera || asset.camera || "",
    lens: asset.setLens || asset.lens || "",
    date: asset.shotDate ?? "",
  };
}

/** Compare the prefix each side has, so `2026-08` falls between `2026` and `2026-09-01`. */
export function onOrAfter(date: string, from: string) {
  return !!date && date.slice(0, from.length) >= from;
}
export function onOrBefore(date: string, to: string) {
  return !!date && date.slice(0, to.length) <= to;
}

/** Tags and places include every parent, so `Places|US` finds all of its places. */
function valuesOf(asset: Asset, property: FilterProperty): string[] {
  switch (property) {
    case "tag":
      return asset.tags.filter((tag) => !isPlace(tag)).flatMap(tagWithAncestors);
    case "place":
      return asset.tags.filter(isPlace).flatMap((tag) => tagWithAncestors(tag).slice(1));
    case "collection":
      return asset.collections;
    case "import":
      return [asset.link ? `${SOURCE}${asset.link.source}` : folderOf(asset)].filter(Boolean);
    case "rating":
      return asset.rating ? [String(asset.rating)] : [];
    default:
      return [filterFacts(asset)[property]].filter(Boolean);
  }
}

export const isRange = (value: string) => /^(from|to):/.test(value);

function matchesDate(date: string, values: string[]) {
  const matches = (value: string) => {
    if (value.startsWith("from:")) return onOrAfter(date, value.slice(5));
    if (value.startsWith("to:")) return onOrBefore(date, value.slice(3));
    return value === NONE ? !date : date.startsWith(value);
  };
  return values.some(isRange) ? values.every(matches) : values.some(matches);
}

function matchesCondition(asset: Asset, { property, values, not }: Condition): boolean {
  const has = valuesOf(asset, property);
  const matches =
    property === "date"
      ? matchesDate(has[0] ?? "", values)
      : values.some((value) => {
          if (value === NONE) return has.length === 0;
          return property === "rating" ? asset.rating >= Number(value) : has.includes(value);
        });
  return matches !== Boolean(not);
}

export function applyFilter(assets: Asset[], filter: Filter): Asset[] {
  return assets.filter((asset) => filter.every((condition) => matchesCondition(asset, condition)));
}

export const conditionOn = (filter: Filter, property: FilterProperty) =>
  filter.find((condition) => condition.property === property);

export const withoutProperty = (filter: Filter, property: FilterProperty): Filter =>
  filter.filter((condition) => condition.property !== property);

/** A chip whose values are being picked: its condition as it was opened, and its place among the chips. */
export type EditedCondition = { condition: Condition; index: number };

/** The filter with the chip being edited still in its place, though its last value was unticked. */
export function withEdited(filter: Filter, edited: EditedCondition | null): Filter {
  if (!edited || conditionOn(filter, edited.condition.property)) return filter;
  return filter.toSpliced(edited.index, 0, { ...edited.condition, values: [] });
}

/** Tick or untick a value. A new rating or date bound replaces the one it conflicts with. */
export function toggleValue(filter: Filter, property: FilterProperty, value: string): Filter {
  const current = conditionOn(filter, property);
  const values = nextValues(property, current?.values ?? [], value);
  if (!current) return [...filter, { property, values }];
  const not = current.not && !values.some(isRange) ? true : undefined;
  return filter
    .map((c) => (c === current ? { property, values, ...(not && { not }) } : c))
    .filter((c) => c.values.length > 0);
}

function nextValues(property: FilterProperty, values: string[], value: string): string[] {
  if (values.includes(value)) return values.filter((v) => v !== value);
  if (property === "rating") return [value];
  if (property !== "date") return [...values, value];
  if (!isRange(value)) return [...values.filter((v) => !isRange(v)), value];
  const bound = value.slice(0, value.indexOf(":") + 1);
  return [...values.filter((v) => isRange(v) && !v.startsWith(bound)), value];
}

/** Only photos with this value, in place of what the property was filtered by. */
export function onlyValue(filter: Filter, property: FilterProperty, value: string): Filter {
  const only = { property, values: [value] };
  return conditionOn(filter, property)
    ? filter.map((c) => (c.property === property ? only : c))
    : [...filter, only];
}

/** Swap "is" and "is not". */
export function flipCondition(filter: Filter, property: FilterProperty): Filter {
  return filter.map((c) =>
    c.property === property ? { property, values: c.values, ...(!c.not && { not: true }) } : c,
  );
}

export type FilterOption = { value: string; label: string; count: number };

/**
 * The values to offer for a property: those the photos in view have, less any
 * that all of them share. Counts are among `candidates` (the photos in view
 * that a search leaves), alongside the other filters.
 */
export function filterOptions(
  inView: Asset[],
  candidates: Asset[],
  filter: Filter,
  property: FilterProperty,
  names: ReadonlyMap<string, string>,
): FilterOption[] {
  const others = applyFilter(candidates, withoutProperty(filter, property));
  const inUse = tally(inView, property);
  const counts = tally(others, property);
  const offered = inView
    .flatMap((asset) => offeredFor(asset, property))
    .filter((value) => (inUse.get(value) ?? 0) < inView.length);
  const chosen = conditionOn(filter, property)?.values ?? [];

  const options = [...new Set([...offered, ...chosen])].map((value) => ({
    value,
    label: filterValueLabel(property, value, names),
    count: isRange(value) ? countDate(others, value) : (counts.get(value) ?? 0),
  }));
  const order = ORDER[property] ?? ((a, b) => a.label.localeCompare(b.label));
  return options.sort((a, b) => Number(b.value === NONE) - Number(a.value === NONE) || order(a, b));
}

type Compare = (a: FilterOption, b: FilterOption) => number;

const highestFirst: Compare = (a, b) => (a.value < b.value ? 1 : -1);

/** Properties whose values aren't listed by label. */
const ORDER: Partial<Record<FilterProperty, Compare>> = {
  rating: highestFirst,
  date: highestFirst,
  // Folders start with their date. Sources are listed after them, by name.
  import: (a, b) => {
    const linked = a.value.startsWith(SOURCE);
    if (linked !== b.value.startsWith(SOURCE)) return linked ? 1 : -1;
    return linked ? a.label.localeCompare(b.label) : highestFirst(a, b);
  },
};

/** A typed date (`2026-08`) as the ends of a range it could be; empty for anything else. */
export function typedDateOptions(
  text: string,
  candidates: Asset[],
  filter: Filter,
  names: ReadonlyMap<string, string>,
): FilterOption[] {
  if (!isPartialDate(text)) return [];
  const others = applyFilter(candidates, withoutProperty(filter, "date"));
  return [`from:${text}`, `to:${text}`].map((value) => ({
    value,
    label: filterValueLabel("date", value, names),
    count: countDate(others, value),
  }));
}

const countDate = (assets: Asset[], value: string) =>
  applyFilter(assets, [{ property: "date", values: [value] }]).length;

/** How many photos each value would match. */
function tally(assets: Asset[], property: FilterProperty): Map<string, number> {
  const counts = new Map<string, number>();
  for (const asset of assets) {
    for (const value of new Set(matchedBy(asset, property))) {
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  return counts;
}

/** The values that would match a photo: a date's year, month and day, and every rating up to its own. */
function matchedBy(asset: Asset, property: FilterProperty): string[] {
  const values = valuesOf(asset, property);
  if (values.length === 0) return [NONE];
  if (property === "date") return values.flatMap((date) => [4, 7, 10].map((length) => date.slice(0, length)));
  if (property === "rating") return Array.from({ length: asset.rating }, (_, i) => String(i + 1));
  return values;
}

/** Dates are offered by month, or by year when that is all a photo has. */
function offeredFor(asset: Asset, property: FilterProperty): string[] {
  const values = valuesOf(asset, property);
  if (property === "date" && values.length) return values.map((date) => date.slice(0, 7));
  return matchedBy(asset, property);
}

/** The properties worth offering: photos in view differ on them, or they already filter. */
export function offeredProperties(inView: Asset[], filter: Filter): FilterProperty[] {
  return FILTER_PROPERTIES.filter(
    (property) =>
      conditionOn(filter, property) ||
      new Set(inView.map((asset) => [...new Set(valuesOf(asset, property))].sort().join("\n"))).size > 1,
  );
}

/** How a value reads in the menu. Collections and linked sources are named by `names`. */
export function filterValueLabel(
  property: FilterProperty,
  value: string,
  names: ReadonlyMap<string, string>,
): string {
  if (value === NONE) return `No ${PROPERTY_LABELS[property].label.toLowerCase()}`;
  switch (property) {
    case "tag":
      return tagLabel(value);
    case "place":
      return value.split("|").slice(1).join(" › ");
    case "rating":
      return value === "5" ? "5★" : `${value}★ and up`;
    case "date":
      if (value.startsWith("from:")) return `From ${formatDate(value.slice(5))}`;
      if (value.startsWith("to:")) return `Until ${formatDate(value.slice(3))}`;
      return formatDate(value);
    case "collection":
      return names.get(value) ?? "Unknown";
    case "import":
      if (value.startsWith(SOURCE)) return names.get(value.slice(SOURCE.length)) ?? "Unknown";
      return value.slice(value.lastIndexOf("/") + 1);
    default:
      return value;
  }
}

/** A chip's words: `is not` and `London, Boston`. A range has no operator to flip. */
export function conditionLabel({ property, values, not }: Condition, names: ReadonlyMap<string, string>) {
  const label = (value: string) => filterValueLabel(property, value, names);
  if (values.some(isRange)) {
    const [first, second] = [...values].sort();
    const to = second && ` ${label(second).replace("Until", "until")}`;
    return { operator: null, value: `${label(first ?? "")}${to ?? ""}` };
  }
  const operator = values.length > 1 ? (not ? "is none of" : "is any of") : not ? "is not" : "is";
  return { operator, value: values.map(label).join(", ") };
}
