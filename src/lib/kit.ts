import type { Gear, Kit, Stock } from "@/lib/api/kit";

/** `Kodak Portra 400`. */
export function stockName(stock: Stock): string {
  return [stock.maker, stock.name].filter(Boolean).join(" ");
}

/** The nickname if there is one, else `Nikon FM2`. */
export function gearName(gear: Gear): string {
  return gear.nickname || [gear.maker, gear.model].filter(Boolean).join(" ");
}

/** Offered as a film stock's type, beside "not said". */
export const STOCK_KINDS = ["Colour negative", "B&W", "Slide"];

export const EMPTY_STOCK: Stock = { maker: "", name: "", kind: "Colour negative", iso: 400 };
export const EMPTY_GEAR: Gear = { maker: "", model: "", nickname: "" };

export type KitField = "stock" | "camera" | "lens";

/**
 * Anything typed into a photo's stock, camera or lens that isn't in the kit
 * yet is added to it. Null when it's already there, so nothing is saved.
 */
export function rememberInKit(kit: Kit, field: KitField, value: string): Kit | null {
  if (!value) return null;
  if (field === "stock") {
    return kit.stocks.some((stock) => stockName(stock) === value)
      ? null
      : { ...kit, stocks: [...kit.stocks, { maker: "", name: value, kind: "", iso: 0 }] };
  }
  const key = field === "camera" ? "cameras" : "lenses";
  return kit[key].some((gear) => gearName(gear) === value)
    ? null
    : { ...kit, [key]: [...kit[key], { maker: "", model: value, nickname: "" }] };
}

/** `<datalist>` ids: what the stock, camera and lens fields offer as you type. */
export const KIT_LISTS = {
  stocks: "kit-stocks",
  cameras: "kit-cameras",
  lenses: "kit-lenses",
} as const;
