import { useNavigate, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";

import { useSetReviewFinished } from "@/lib/api/reviews";
import { reported } from "@/lib/query-client";
import { tallyText, undecidedIn, type Review } from "@/lib/review";
import { closeWithVault } from "@/lib/vault-toasts";
import { uiStore } from "@/stores/ui-store";

import { useReview } from "@/hooks/use-review";

/** Ending a review, which only the person does. */
export function useFinishReview() {
  const router = useRouter();
  const navigate = useNavigate();
  const { countsOf } = useReview();
  const { mutateAsync: setFinished } = useSetReviewFinished();

  const reopen = async (reviewId: string) => {
    await setFinished({ id: reviewId, finished: false });
    await navigate({ to: "/review/$reviewId", params: { reviewId } });
  };

  const finish = async (review: Review) => {
    const description = tallyText(countsOf(review));
    // Before it's finished, or its page would find it gone and go to the list by itself.
    if (router.state.location.pathname === `/review/${review.id}`) {
      router.history.push(review.backTo || "/review");
    }
    await setFinished({ id: review.id, finished: true });
    closeWithVault(
      toast("Review finished", {
        description,
        // Nothing else in the app opens a finished review again.
        duration: 10_000,
        action: { label: "Reopen", onClick: () => void reopen(review.id).catch(reported) },
      }),
    );
  };

  return {
    finish: (review: Review) => void finish(review).catch(reported),
    /** Asks first when some photos aren't decided. */
    done: (review: Review) => {
      if (undecidedIn(countsOf(review)) > 0) uiStore.actions.askToFinishReview(review.id);
      else void finish(review).catch(reported);
    },
  };
}
