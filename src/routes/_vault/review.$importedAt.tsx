import { createFileRoute, Navigate } from "@tanstack/react-router";

import { ReviewScreen } from "@/components/review/review-screen";
import { useReview } from "@/hooks/use-review";

export const Route = createFileRoute("/_vault/review/$importedAt")({ component: ReviewImportPage });

function ReviewImportPage() {
  const { batch } = useReview();
  return batch ? <ReviewScreen batch={batch} /> : <Navigate to="/review" replace />;
}
