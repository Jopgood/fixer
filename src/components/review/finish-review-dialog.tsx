import { HotkeysProvider } from "@tanstack/react-hotkeys";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useFinishReview } from "@/hooks/use-finish-review";
import { useLastValue } from "@/hooks/use-last-value";
import { useReview } from "@/hooks/use-review";
import { undecidedText } from "@/lib/review";
import { uiStore, useUi } from "@/stores/ui-store";

/** Asked before a review with photos still to decide is finished. */
export function FinishReviewDialog() {
  const requested = useUi((s) => s.finishReviewRequest);
  const { reviews, countsOf } = useReview();
  const { finish } = useFinishReview();
  const review = reviews.find(({ id }) => id === requested) ?? null;
  const shown = useLastValue(review);

  return (
    <AlertDialog
      open={review !== null}
      onOpenChange={(open) => !open && uiStore.actions.dismissFinishReview()}
    >
      <AlertDialogContent size="sm">
        <HotkeysProvider scope="finish-review" exclusive>
          <AlertDialogHeader>
            <AlertDialogTitle>Finish this review?</AlertDialogTitle>
            <AlertDialogDescription>{shown && undecidedText(countsOf(shown))}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep reviewing</AlertDialogCancel>
            <AlertDialogAction onClick={() => review && finish(review)}>Finish</AlertDialogAction>
          </AlertDialogFooter>
        </HotkeysProvider>
      </AlertDialogContent>
    </AlertDialog>
  );
}
