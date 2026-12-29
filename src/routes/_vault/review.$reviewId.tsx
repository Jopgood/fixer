import { createFileRoute, Navigate } from "@tanstack/react-router";

import { ReviewScreen } from "@/components/review/review-screen";
import { useReview } from "@/hooks/use-review";
import { reviewSearchSchema } from "@/lib/review-search";

export const Route = createFileRoute("/_vault/review/$reviewId")({
  validateSearch: reviewSearchSchema,
  component: ReviewPage,
});

function ReviewPage() {
  const { review } = useReview();
  return review ? <ReviewScreen review={review} /> : <Navigate to="/review" replace />;
}
