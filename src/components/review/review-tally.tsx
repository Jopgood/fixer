import { useReviewPhotos } from "@/hooks/use-review-photos";

export function ReviewTally() {
  const { kept, removed, skipped } = useReviewPhotos().counts;

  return (
    <p className="flex gap-4 text-muted-foreground tabular-nums">
      <span>{kept.toLocaleString()} kept</span>
      <span>{removed.toLocaleString()} removed</span>
      <span>{skipped.toLocaleString()} skipped</span>
    </p>
  );
}
