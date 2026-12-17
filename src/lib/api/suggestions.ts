import { invoke } from "@tauri-apps/api/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { updateCachedAssets, type Suggestion } from "@/lib/api/assets";
import { applyReview, type SuggestionPick } from "@/lib/asset-edits";
import { withEvents } from "@/lib/tauri";

/** What sending these frames would cost, or why it can't happen. */
export type SuggestEstimate = {
  frames: number;
  dollars: number;
  model: string;
  /** Set when AI is off or has no key: the reason to show instead. */
  blocked: string | null;
};

/** One frame's answer, emitted as `suggest-progress`. */
export type SuggestProgress = {
  done: number;
  total: number;
  id: number;
  suggestions: Suggestion[];
  error: string | null;
};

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

/** Stop a batch: frames already sent finish, nothing more goes out. */
export function cancelSuggestions() {
  return invoke<void>("cancel_suggest");
}

/** Accept or reject waiting suggestions: all of them, or one kind and value. */
export function useReviewSuggestions() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ ids, accept, pick }: { ids: number[]; accept: boolean; pick?: SuggestionPick }) =>
      invoke<void>("review_suggestions", {
        ids,
        accept,
        kind: pick?.kind ?? null,
        value: pick?.value ?? null,
      }),
    onSuccess: (_, { ids, accept, pick }) =>
      updateCachedAssets(queryClient, ids, (asset) => applyReview(asset, accept, pick)),
  });
}
