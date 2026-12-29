import { ReviewTally } from "@/components/review/review-tally";
import { ReviewUndo } from "@/components/review/review-undo";
import { Slider } from "@/components/ui/slider";
import { useReviewPhotos } from "@/hooks/use-review-photos";
import { useReviewSearch, useUpdateReviewSearch } from "@/hooks/use-review-search";
import { useSimilarGroups } from "@/hooks/use-similar-groups";
import { pluralize } from "@/lib/format";
import { ALIKE_LEVELS } from "@/lib/similar";
import { selectionStore } from "@/stores/selection-store";

/** How far through the review it is, which group this is, and how alike photos in a group are. */
export function SimilarHeader() {
  const { counts } = useReviewPhotos();
  const { deciding, groups, at, group } = useSimilarGroups();
  const { alike } = useReviewSearch();
  const updateSearch = useUpdateReviewSearch();
  const alikeGroups = groups.filter((group) => !group.alone).length;
  const count = pluralize(group?.photos.length ?? 0, "photo");

  return (
    <>
      <div className="flex min-h-11 flex-none items-center gap-4 border-b px-5 py-1.5">
        <span className="tabular-nums">
          {deciding === "skipped"
            ? `${pluralize(counts.skipped, "skipped photo")} left`
            : `${counts.waiting.toLocaleString()} to decide`}
        </span>
        <ReviewTally />
        <div className="ml-auto">
          <ReviewUndo />
        </div>
      </div>
      <div className="flex flex-none flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 text-muted-foreground">
        <p role="status" className="mr-auto flex gap-4 tabular-nums">
          <span className="text-foreground">
            {group?.alone
              ? "Nothing similar"
              : `Group ${(at + 1).toLocaleString()} of ${alikeGroups.toLocaleString()}`}
          </span>
          <span>{group?.alone ? `${count} on their own` : count}. Tick the ones to keep.</span>
        </p>
        <div className="flex items-center gap-2.5">
          <span>Closer match</span>
          <Slider
            aria-label="How alike photos must be"
            min={0}
            max={ALIKE_LEVELS.length - 1}
            value={[ALIKE_LEVELS.indexOf(alike)]}
            onValueChange={([level = 1]) => {
              selectionStore.actions.untickAll();
              selectionStore.actions.lookAt(group?.photos[0]?.id ?? null);
              const to = ALIKE_LEVELS[level];
              void updateSearch({ alike: to === "usual" ? undefined : to });
            }}
            className="w-32"
          />
          <span>Looser</span>
        </div>
      </div>
    </>
  );
}
