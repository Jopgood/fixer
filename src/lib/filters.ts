import { z } from "zod";

import type { Asset } from "@/lib/api/assets";
import type { RollWithCount } from "@/lib/api/rolls";
import { isPartialDate } from "@/lib/dates";
import { formatDate } from "@/lib/format";
import { isPlace, tagLabel, tagWithAncestors } from "@/lib/tags";

/** What photos can be filtered by, in the order the filter menu lists them. */
export const FILTER_PROPERTIES = [
  "tag",
  "place",
  "collection",
  "rating",
  "date",
  "stock",
  "camera",
  "lens",
  "roll",
] as const;
export type FilterProperty = (typeof FILTER_PROPERTIES)[number];

/**
 * One filter chip: the property has any of `values`, or none of them with `not`.
 * A rating is a single minimum. A date is any of several partial dates
 * (`2026-08`), or a range of `from:2026-08` and `to:2026-09`.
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

export type RollsById = ReadonlyMap<string, RollWithCount>;

/** A photo's facts as the filters see them: a frame takes stock, camera and lens from its roll. */
export function filterFacts(asset: Asset, rolls: RollsById) {
  const roll = asset.rollId ? rolls.get(asset.rollId) : undefined;
  return {
    stock: roll?.stock ?? "",
    camera: asset.setCamera || roll?.camera || asset.camera || "",
    lens: asset.setLens || roll?.lens || asset.lens || "",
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
function valuesOf(asset: Asset, property: FilterProperty, rolls: RollsById): string[] {
  switch (property) {
    case "tag":
      return asset.tags.filter((tag) => !isPlace(tag)).flatMap(tagWithAncestors);
    case "place":
      return asset.tags.filter(isPlace).flatMap((tag) => tagWithAncestors(tag).slice(1));
    case "collection":
      return asset.collections;
    case "rating":
      return asset.rating ? [String(asset.rating)] : [];
    case "roll":
      return asset.rollId ? [asset.rollId] : [];
    default:
      return [filterFacts(asset, rolls)[property]].filter(Boolean);
  }
}

export const isRange = (value: string) => /^(from|to):/.test(value);

function matchesDate(date: string, values: string[]) {
  const matches = (value: string) => {
    if (value.startsWith("from:")) return onOrAfter(date, value.slice(5));
    if (value.startsWith("to:")) return onOrBefore(date, value.slice(3));
    return date.startsWith(value);
  };
  return values.some(isRange) ? values.every(matches) : values.some(matches);
}

function matchesCondition(asset: Asset, { property, values, not }: Condition, rolls: RollsById): boolean {
  const has = valuesOf(asset, property, rolls);
  const matches =
    property === "rating"
      ? asset.rating >= Number(values[0])
      : property === "date"
        ? matchesDate(has[0] ?? "", values)
        : values.some((value) => has.includes(value));
  return matches !== Boolean(not);
}

export function applyFilter(assets: Asset[], filter: Filter, rolls: RollsById): Asset[] {
  return assets.filter((asset) => filter.every((condition) => matchesCondition(asset, condition, rolls)));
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
  rolls: RollsById,
  names: ReadonlyMap<string, string>,
): FilterOption[] {
  const others = applyFilter(candidates, withoutProperty(filter, property), rolls);
  const inUse = tally(inView, property, rolls);
  const counts = tally(others, property, rolls);
  const offered = inView
    .flatMap((asset) => offeredFor(asset, property, rolls))
    .filter((value) => (inUse.get(value) ?? 0) < inView.length);
  const chosen = conditionOn(filter, property)?.values ?? [];

  const options = [...new Set([...offered, ...chosen])].map((value) => ({
    value,
    label: filterValueLabel(property, value, names),
    count: isRange(value) ? countDate(others, value, rolls) : (counts.get(value) ?? 0),
  }));
  return property === "rating" || property === "date"
    ? options.sort((a, b) => (a.value < b.value ? 1 : -1))
    : options.sort((a, b) => a.label.localeCompare(b.label));
}

/** A typed date (`2026-08`) as the ends of a range it could be; empty for anything else. */
export function typedDateOptions(
  text: string,
  candidates: Asset[],
  filter: Filter,
  rolls: RollsById,
  names: ReadonlyMap<string, string>,
): FilterOption[] {
  if (!isPartialDate(text)) return [];
  const others = applyFilter(candidates, withoutProperty(filter, "date"), rolls);
  return [`from:${text}`, `to:${text}`].map((value) => ({
    value,
    label: filterValueLabel("date", value, names),
    count: countDate(others, value, rolls),
  }));
}

const countDate = (assets: Asset[], value: string, rolls: RollsById) =>
  applyFilter(assets, [{ property: "date", values: [value] }], rolls).length;

/** How many photos each value would match. */
function tally(assets: Asset[], property: FilterProperty, rolls: RollsById): Map<string, number> {
  const counts = new Map<string, number>();
  for (const asset of assets) {
    for (const value of new Set(matchedBy(asset, property, rolls))) {
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  return counts;
}

/** The values that would match a photo: a date's year, month and day, and every rating up to its own. */
function matchedBy(asset: Asset, property: FilterProperty, rolls: RollsById): string[] {
  const values = valuesOf(asset, property, rolls);
  if (property === "date") return values.flatMap((date) => [4, 7, 10].map((length) => date.slice(0, length)));
  if (property === "rating") return Array.from({ length: asset.rating }, (_, i) => String(i + 1));
  return values;
}

/** Dates are offered by month, or by year when that is all a photo has. */
function offeredFor(asset: Asset, property: FilterProperty, rolls: RollsById): string[] {
  if (property === "date") return valuesOf(asset, property, rolls).map((date) => date.slice(0, 7));
  return matchedBy(asset, property, rolls);
}

/** The properties worth offering: photos in view differ on them, or they already filter. */
export function offeredProperties(inView: Asset[], filter: Filter, rolls: RollsById): FilterProperty[] {
  return FILTER_PROPERTIES.filter(
    (property) =>
      conditionOn(filter, property) ||
      new Set(inView.map((asset) => [...new Set(valuesOf(asset, property, rolls))].sort().join("\n"))).size >
        1,
  );
}

/** How a value reads in the menu. Collections and rolls are named by `names`. */
export function filterValueLabel(
  property: FilterProperty,
  value: string,
  names: ReadonlyMap<string, string>,
): string {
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
    case "roll":
      return names.get(value) ?? "Unknown";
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
