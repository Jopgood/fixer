import { FilterPill } from "@/components/filter-pill";
import { AllDecided } from "@/components/review/all-decided";
import { ReviewUndo } from "@/components/review/review-undo";
import { useReviewPhotos } from "@/hooks/use-review-photos";
import { useReviewSearch, useUpdateReviewSearch } from "@/hooks/use-review-search";
import { DECISION_LABELS } from "@/lib/review";
import { selectionStore } from "@/stores/selection-store";

/** Which of the review's photos the grid shows, by what was decided. */
export function ReviewFilters() {
  const { photos, counts } = useReviewPhotos();
  const { decision } = useReviewSearch();
  const updateSearch = useUpdateReviewSearch();

  return (
    <div className="flex min-h-11 flex-none items-center gap-2 border-b px-5 py-1.5">
      <div role="group" aria-label="Show" className="flex flex-wrap items-center gap-2">
        {([undefined, "waiting", "kept", "removed", "skipped"] as const).map((shown) => (
          <FilterPill
            key={shown ?? "all"}
            pressed={shown === decision}
            count={shown ? counts[shown] : photos.length}
            onClick={() => {
              selectionStore.actions.untickAll();
              void updateSearch({ decision: shown });
            }}
          >
            {shown === undefined ? "All" : DECISION_LABELS[shown] || "To decide"}
          </FilterPill>
        ))}
      </div>
      <div className="ml-auto flex items-center gap-2">
        <AllDecided />
        <ReviewUndo />
      </div>
    </div>
  );
}
