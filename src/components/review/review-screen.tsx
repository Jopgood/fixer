import { Link, useNavigate } from "@tanstack/react-router";

import { BrowserTopbar } from "@/components/browser/browser-topbar";
import { Loupe } from "@/components/browser/loupe";
import { OptionSelect } from "@/components/option-select";
import { Filmstrip } from "@/components/review/filmstrip";
import { ReviewControls } from "@/components/review/review-controls";
import { ReviewFinished } from "@/components/review/review-finished";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { usePrepareNextPreview } from "@/hooks/use-prepare-next-preview";
import { useReview } from "@/hooks/use-review";
import { useReviewCommands } from "@/hooks/use-review-commands";
import { useReviewHotkeys } from "@/hooks/use-review-hotkeys";
import { batchLabel, nextUndecided, undecidedIn, type ReviewBatch } from "@/lib/review";

/** One import, photo by photo: keep, remove or skip each. */
export function ReviewScreen({ batch }: { batch: ReviewBatch }) {
  useReviewHotkeys();
  const navigate = useNavigate();
  const { batches, current } = useReview();
  const { keepRest } = useReviewCommands();
  const { photos, counts } = batch;
  usePrepareNextPreview(current ? nextUndecided(photos, current.id) : undefined);

  const choices = batches.filter((other) => other === batch || undecidedIn(other) > 0);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <BrowserTopbar crumbs={{ section: "To review", page: batchLabel(batch) }}>
        {choices.length > 1 && (
          <OptionSelect
            label="Import to review"
            value={batch.importedAt}
            options={choices.map((choice) => ({
              value: choice.importedAt,
              label: `${batchLabel(choice)} (${undecidedIn(choice).toLocaleString()})`,
            }))}
            onValueChange={(importedAt) =>
              void navigate({ to: "/review/$importedAt", params: { importedAt } })
            }
            // Focused, it would take the next K, X or S for itself.
            onCloseAutoFocus={(event) => event.preventDefault()}
          />
        )}
      </BrowserTopbar>
      <Progress
        aria-label="Reviewed"
        value={(100 * (photos.length - counts.waiting)) / photos.length}
        className="h-0.5 flex-none rounded-none bg-transparent"
      />
      {current ? (
        <>
          <div className="flex flex-none items-center gap-4 px-5 pt-4 text-muted-foreground tabular-nums">
            <span className="text-foreground">
              {(photos.indexOf(current) + 1).toLocaleString()} of {photos.length.toLocaleString()}
            </span>
            <span className="mr-auto truncate font-mono text-[11px]">{current.originalFilename}</span>
            <span>{counts.kept.toLocaleString()} kept</span>
            <span>{counts.removed.toLocaleString()} removed</span>
            <span>{counts.skipped.toLocaleString()} skipped</span>
          </div>
          <Loupe key={current.id} asset={current} />
          <ReviewControls favourite={current.favorite} />
          <div className="flex-none pt-4">
            <Filmstrip photos={photos} currentId={current.id} />
          </div>
          <footer className="flex flex-none items-center justify-between gap-4 px-5 pt-1 pb-3 text-muted-foreground">
            <p>
              Removed photos go to{" "}
              <Button variant="link" size="sm" className="h-auto p-0" asChild>
                <Link to="/deleted">Recently Deleted</Link>
              </Button>
              . Stop whenever you like: Fixer picks up at the same photo.
            </p>
            {keepRest.enabled && (
              <Button variant="ghost" size="sm" onClick={keepRest.run}>
                {keepRest.label}
              </Button>
            )}
          </footer>
        </>
      ) : (
        <ReviewFinished batch={batch} />
      )}
    </div>
  );
}
