import { createFileRoute, Navigate } from "@tanstack/react-router";
import { SquareCheckIcon } from "lucide-react";

import { BrowserTopbar } from "@/components/browser/browser-topbar";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { useReview } from "@/hooks/use-review";
import { undecidedIn } from "@/lib/review";

export const Route = createFileRoute("/_vault/review/")({ component: ReviewPage });

/** Straight to the newest import with something left to decide. */
function ReviewPage() {
  const { batches } = useReview();
  const newest = batches.find((batch) => undecidedIn(batch) > 0);
  if (newest) {
    return <Navigate to="/review/$importedAt" params={{ importedAt: newest.importedAt }} replace />;
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <BrowserTopbar crumbs={{ section: "Library", page: "To review" }} />
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <SquareCheckIcon />
          </EmptyMedia>
          <EmptyTitle>Nothing to review</EmptyTitle>
          <EmptyDescription>
            Photos wait here when an import or a source is set to review them.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    </div>
  );
}
