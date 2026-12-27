import { invoke } from "@tauri-apps/api/core";
import { useIsMutating, useMutation, useQueryClient } from "@tanstack/react-query";

import {
  PHOTO_EDITS,
  replaceCachedAssets,
  updateCachedAssets,
  type Asset,
  type Suggestion,
} from "@/lib/api/assets";
import type { Progress } from "@/lib/api/library";
import { withEvents } from "@/lib/tauri";

const SUGGEST_RUN = ["suggest"];

/** What sending these frames would cost, or why it can't happen. */
export type SuggestEstimate = {
  frames: number;
  dollars: number;
  model: string;
  /** Set when AI is off or has no key: the reason to show instead. */
  blocked: string | null;
};

/** One frame's answer, emitted as `suggest-progress`. */
type SuggestProgress = Progress & {
  id: number;
  suggestions: Suggestion[];
  error: string | null;
};

/** One waiting suggestion, by what it says rather than where it sits in a list. */
export type SuggestionPick = Pick<Suggestion, "kind" | "value">;

export type SuggestReport = { done: number; failed: number; error: string | null; cancelled: boolean };

/** Asks before anything is sent: the count and cost come back first. */
export function useSuggestEstimate() {
  return useMutation({
    mutationFn: ({ ids, again }: { ids: number[]; again: boolean }) =>
      invoke<SuggestEstimate>("suggest_estimate", { ids, again }),
  });
}

/**
 * Ask Claude for suggestions, four frames at a time. Each answer lands in the
 * cache as it arrives, so the grid fills in while the batch runs.
 */
export function useRunSuggestions() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: SUGGEST_RUN,
    mutationFn: ({
      ids,
      again,
      onProgress,
    }: {
      ids: number[];
      again: boolean;
      onProgress: (progress: SuggestProgress) => void;
    }) =>
      withEvents<SuggestReport, SuggestProgress>(
        "suggest-progress",
        (progress) => {
          if (!progress.error) {
            updateCachedAssets(queryClient, [progress.id], (asset) => ({
              ...asset,
              suggestions: progress.suggestions,
            }));
          }
          onProgress(progress);
        },
        () => invoke<SuggestReport>("suggest", { ids, again }),
      ),
  });
}

/** A batch is out with Claude and can be stopped. */
export function useSuggesting(): boolean {
  return useIsMutating({ mutationKey: SUGGEST_RUN }) > 0;
}

/** Stop a batch: frames already sent finish, nothing more goes out. */
export function cancelSuggestions() {
  return invoke<void>("cancel_suggest");
}

/** Accept or reject waiting suggestions: all of them, or one kind and value. */
export function useReviewSuggestions() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: PHOTO_EDITS,
    mutationFn: ({ ids, accept, pick }: { ids: number[]; accept: boolean; pick?: SuggestionPick }) =>
      invoke<Asset[]>("review_suggestions", {
        ids,
        accept,
        kind: pick?.kind ?? null,
        value: pick?.value ?? null,
      }),
    onSuccess: (updated) => replaceCachedAssets(queryClient, updated),
  });
}
