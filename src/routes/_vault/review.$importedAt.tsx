import { createFileRoute, Navigate } from "@tanstack/react-router";

import { ReviewScreen } from "@/components/review/review-screen";
import { useReview } from "@/hooks/use-review";
import { reviewSearchSchema } from "@/lib/review-search";

export const Route = createFileRoute("/_vault/review/$importedAt")({
  validateSearch: reviewSearchSchema,
  component: ReviewImportPage,
});

function ReviewImportPage() {
  const { batch } = useReview();
  return batch ? <ReviewScreen batch={batch} /> : <Navigate to="/review" replace />;
}
