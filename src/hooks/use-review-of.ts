import { useNavigate, useRouter } from "@tanstack/react-router";

import type { Asset } from "@/lib/api/assets";
import { useStartReview, type NewReview } from "@/lib/api/reviews";
import { reported } from "@/lib/query-client";
import { matchingReview } from "@/lib/review";

import { useReview } from "@/hooks/use-review";

/** Reviewing some photos: carries on with the open review of exactly those, or starts one. */
export function useReviewOf() {
  const router = useRouter();
  const navigate = useNavigate();
  const { reviews } = useReview();
  const { mutateAsync: start, isPending } = useStartReview();

  return (photos: Asset[], about: Pick<NewReview, "name" | "startedFrom">) => {
    const open = matchingReview(reviews, photos);

    const run = async () => {
      const ids = photos.map((photo) => photo.id);
      const review = open ?? (await start({ ...about, backTo: router.state.location.href, ids }));
      await navigate({ to: "/review/$reviewId", params: { reviewId: review.id } });
    };

    return {
      label: open ? "Continue review" : "Review",
      run: () => void run().catch(reported),
      enabled: photos.length > 0 && !isPending,
    };
  };
}
