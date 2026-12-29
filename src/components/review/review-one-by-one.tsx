import { Loupe } from "@/components/browser/loupe";
import { AllDecided } from "@/components/review/all-decided";
import { Filmstrip } from "@/components/review/filmstrip";
import { ReviewControls } from "@/components/review/review-controls";
import { ReviewFootnote } from "@/components/review/review-footnote";
import { ReviewTally } from "@/components/review/review-tally";
import { Button } from "@/components/ui/button";
import { usePrepareNextPreview } from "@/hooks/use-prepare-next-preview";
import { useReviewCommands } from "@/hooks/use-review-commands";
import { useReviewPhotos } from "@/hooks/use-review-photos";
import type { Asset } from "@/lib/api/assets";
import { nextUndecided } from "@/lib/review";

/** One photo large, with the rest of the review in a strip below. */
export function ReviewOneByOne({ current }: { current: Asset }) {
  const { photos, latestDecision } = useReviewPhotos();
  const { keepRest } = useReviewCommands();
  usePrepareNextPreview(nextUndecided(photos, current.id, latestDecision));

  return (
    <>
      <div className="flex flex-none items-center gap-4 px-5 pt-4 text-muted-foreground tabular-nums">
        <span className="text-foreground">
          {(photos.indexOf(current) + 1).toLocaleString()} of {photos.length.toLocaleString()}
        </span>
        <span className="mr-auto truncate font-mono text-[11px]">{current.originalFilename}</span>
        <ReviewTally />
        <AllDecided />
      </div>
      <Loupe key={current.id} asset={current} />
      <ReviewControls favourite={current.favorite} />
      <div className="flex-none pt-4">
        <Filmstrip photos={photos} currentId={current.id} />
      </div>
      <footer className="flex flex-none items-center justify-between gap-4 px-5 pt-1 pb-3">
        <ReviewFootnote />
        {keepRest.enabled && (
          <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={keepRest.run}>
            {keepRest.label}
          </Button>
        )}
      </footer>
    </>
  );
}
