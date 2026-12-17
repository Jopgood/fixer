/** Offered in the roll's Format field; anything else can be typed. */
export const FILM_FORMATS = ["35mm", "Half frame", "120", "220", "4×5", "Instant"];

/** Offered as a film stock's type in the kit. Empty means not said. */
export const STOCK_KINDS = ["Colour negative", "B&W", "Slide", ""];

/** Stops a roll can be pushed or pulled. */
export const PUSH_STEPS = [-2, -1, 0, 1, 2, 3];

export function pushLabel(stops: number): string {
  if (stops === 0) return "Box speed";
  return stops > 0 ? `Push +${stops}` : `Pull ${stops}`;
}
