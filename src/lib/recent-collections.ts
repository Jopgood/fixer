/** `collections` with the `recent` ones first, in that order; the rest keep theirs. */
export function recentFirst<T extends { id: string }>(collections: T[], recent: readonly string[]): T[] {
  const place = new Map(recent.map((id, index) => [id, index]));
  const placeOf = ({ id }: T) => place.get(id) ?? recent.length;
  return collections.toSorted((a, b) => placeOf(a) - placeOf(b));
}
