import { Link } from "@tanstack/react-router";
import { CheckIcon, XIcon } from "lucide-react";

import { ReviewButton } from "@/components/review/review-button";
import { ReviewFootnote } from "@/components/review/review-footnote";
import { Button } from "@/components/ui/button";
import { useReviewCommands } from "@/hooks/use-review-commands";
import { useReviewPhotos } from "@/hooks/use-review-photos";
import { displayName, pluralize } from "@/lib/format";

/** What can be done with the photos ticked or the one with the focus ring, or ways to tick some. */
export function ReviewGridBar() {
  const { photos, counts, ticked, ringed } = useReviewPhotos();
  const { clear, remove, skip, keep, tickAll, keepRest } = useReviewCommands();

  const progress =
    counts.waiting === 0
      ? `You have been through ${photos.length === 1 ? "the photo" : `all ${pluralize(photos.length, "photo")}`}.`
      : "Tick photos, or a whole day, to keep or remove them together.";

  return (
    <div className="flex flex-none flex-col gap-2 border-t px-5 pt-3 pb-3">
      <div
        role="group"
        aria-label="Decide"
        data-keeps-ring
        className="flex min-h-10 flex-wrap items-center justify-end gap-2"
      >
        {ticked.length > 0 || ringed ? (
          <>
            <p role="status" className="mr-auto truncate tabular-nums">
              {!ringed
                ? `${ticked.length.toLocaleString()} selected`
                : counts.waiting === 0
                  ? progress
                  : displayName(ringed)}
            </p>
            {!ringed && <ReviewButton command={clear} variant="ghost" />}
            <ReviewButton command={remove} variant="outline">
              <XIcon data-icon="inline-start" />
            </ReviewButton>
            <ReviewButton command={skip} variant="outline" />
            <ReviewButton command={keep}>
              <CheckIcon data-icon="inline-start" />
            </ReviewButton>
          </>
        ) : (
          <>
            <p role="status" className="mr-auto text-muted-foreground">
              {progress}
            </p>
            {tickAll.enabled && (
              <Button variant="ghost" size="lg" className="h-10" onClick={tickAll.run}>
                {tickAll.label}
              </Button>
            )}
            {keepRest.enabled && (
              <Button variant="outline" size="lg" className="h-10" onClick={keepRest.run}>
                {keepRest.label}
              </Button>
            )}
            {counts.waiting === 0 && (
              <Button size="lg" className="h-10" asChild>
                <Link to="/photos">Done</Link>
              </Button>
            )}
          </>
        )}
      </div>
      <ReviewFootnote />
    </div>
  );
}
