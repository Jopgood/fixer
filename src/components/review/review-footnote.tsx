import { Link } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { useReview } from "@/hooks/use-review";
import { isFromImport } from "@/lib/review";

export function ReviewFootnote() {
  const { review } = useReview();

  return (
    <p className="text-muted-foreground">
      {review && !isFromImport(review) && "Keep leaves a photo as it is. "}
      Removed photos go to{" "}
      <Button variant="link" size="sm" className="h-auto p-0" asChild>
        <Link to="/deleted">Recently Deleted</Link>
      </Button>
      . Leave whenever you like: this stays in To review until you choose Done.
    </p>
  );
}
