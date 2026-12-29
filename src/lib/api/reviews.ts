import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";

/** A review nobody has finished yet (mirrors `reviews::OpenReview`). */
export type OpenReview = {
  id: string;
  name: string;
  startedAt: string;
  /** What it was started from, in words. Empty for an import's own review. */
  startedFrom: string;
  /** The page to go back to once it's finished. */
  backTo: string;
  /** Its photos, those since removed included. */
  ids: number[];
};

export type NewReview = Pick<OpenReview, "name" | "startedFrom" | "backTo" | "ids">;

/** Newest first. */
export const reviewsQueryOptions = queryOptions({
  queryKey: ["reviews"],
  queryFn: () => invoke<OpenReview[]>("list_reviews"),
});

export function useOpenReviews() {
  return useSuspenseQuery(reviewsQueryOptions).data;
}

export function useStartReview() {
  const queryClient = useQueryClient();

  return useMutation({
    scope: { id: "reviews" },
    mutationFn: (review: NewReview) => invoke<OpenReview>("start_review", { review }),
    onSuccess: (started) =>
      queryClient.setQueryData(reviewsQueryOptions.queryKey, (open = []) => [started, ...open]),
  });
}

export function useSetReviewFinished() {
  const queryClient = useQueryClient();

  return useMutation({
    scope: { id: "reviews" },
    mutationFn: (change: { id: string; finished: boolean }) => invoke<void>("set_review_finished", change),
    onSuccess: () => queryClient.invalidateQueries(reviewsQueryOptions),
  });
}
