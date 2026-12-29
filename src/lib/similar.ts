import type { Asset } from "@/lib/api/assets";

/** How alike photos in a group are, from the closest match to the loosest. */
export const ALIKE_LEVELS = ["closer", "usual", "looser"] as const;

export type AlikeLevel = (typeof ALIKE_LEVELS)[number];

export type SimilarGroup = {
  photos: Asset[];
  /** The photos that are like none of the others, together at the end. */
  alone: boolean;
};

/** These photos in their groups. One whose group has all been decided but for itself is on its own. */
export function similarGroups(photos: Asset[], groups: number[][]): SimilarGroup[] {
  const left = new Map(photos.map((photo) => [photo.id, photo]));
  const alike = groups
    .map((ids) => ids.flatMap((id) => left.get(id) ?? []))
    .filter((group) => group.length > 1);
  for (const photo of alike.flat()) left.delete(photo.id);
  const alone = [...left.values()];
  return [
    ...alike.map((photos) => ({ photos, alone: false })),
    ...(alone.length > 0 ? [{ photos: alone, alone: true }] : []),
  ];
}

export function sharpestOf(
  { photos, alone }: SimilarGroup,
  sharpness: Record<number, number>,
): Asset | undefined {
  if (alone) return undefined;
  return photos.reduce((best, photo) =>
    (sharpness[photo.id] ?? 0) > (sharpness[best.id] ?? 0) ? photo : best,
  );
}
