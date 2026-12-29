import { invoke } from "@tauri-apps/api/core";
import { queryOptions } from "@tanstack/react-query";

/** Mirrors `Similar` in Rust. */
type SimilarPhotos = {
  /** Groups of two or more photo ids, for each of `ALIKE_LEVELS`. */
  groups: number[][][];
  /** By photo id. A photo that couldn't be read has none. */
  sharpness: Record<number, number>;
};

/** Slow the first time, as each photo is looked at once. */
export function similarPhotosQueryOptions(ids: number[]) {
  return queryOptions({
    queryKey: ["similar-photos", ids],
    queryFn: () => invoke<SimilarPhotos>("similar_photos", { ids }),
  });
}
