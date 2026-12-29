import { useQueryClient } from "@tanstack/react-query";

import {
  assetsQueryOptions,
  useDecidePhotos,
  useEditAssets,
  useUnsavedDecisions,
  type Asset,
  type ReviewDecision,
} from "@/lib/api/assets";
import type { Command, KeyCommand } from "@/lib/commands";
import { reported } from "@/lib/query-client";
import { decisionOf, firstWaiting, nextUndecided, undecidedIn } from "@/lib/review";
import { SHORTCUTS } from "@/lib/shortcuts";
import { reviewStore, useLastReviewStep } from "@/stores/review-store";
import { selectionStore } from "@/stores/selection-store";

import { useReview } from "@/hooks/use-review";
import { useZoomCommands } from "@/hooks/use-zoom-commands";

/** What can be done in the review that's open: its buttons, keys and ⌘K all take them from here. */
export function useReviewCommands() {
  const queryClient = useQueryClient();
  const { batch, current } = useReview();
  const { mutateAsync: decide } = useDecidePhotos();
  const unsaved = useUnsavedDecisions();
  const editAssets = useEditAssets();
  const lastStep = useLastReviewStep();
  const zoom = useZoomCommands(current !== null);
  const photos = batch?.photos ?? [];
  const at = current ? photos.indexOf(current) : -1;

  const latestDecision = (photo: Asset) => unsaved.get(photo.id) ?? decisionOf(photo);

  const save = (chosen: Asset[], decision: ReviewDecision) => {
    const step = { ids: chosen.map((photo) => photo.id), before: latestDecision(chosen[0]!) };
    reviewStore.actions.add(step);
    return decide({ ids: step.ids, decision }).catch((error: unknown) => {
      reviewStore.actions.drop(step);
      throw error;
    });
  };

  const mark = async (decision: ReviewDecision) => {
    if (!current || !batch) return;
    const { id } = current;
    const next = nextUndecided(photos, id);
    selectionStore.actions.focus(next?.id ?? id);
    if (next) return void save([current], decision).catch(reported);

    // At the end: only once it's saved is it known what's left.
    await save([current], decision);
    if (selectionStore.state.focusedId !== id) return;
    const saved = new Map(
      queryClient.getQueryData(assetsQueryOptions.queryKey)?.map((asset) => [asset.id, asset]),
    );
    const missed = firstWaiting(photos.map((photo) => saved.get(photo.id) ?? photo));
    if (missed) selectionStore.actions.focus(missed.id);
    else selectionStore.actions.clear();
  };

  const decision = (label: string, shortcut: KeyCommand["shortcut"], value: ReviewDecision): KeyCommand => ({
    label,
    shortcut,
    run: () => void mark(value).catch(reported),
    enabled: current !== null,
  });

  const move = (label: string, shortcut: KeyCommand["shortcut"], to: Asset | undefined): KeyCommand => ({
    label,
    shortcut,
    run: () => to && selectionStore.actions.focus(to.id),
    enabled: current !== null && to !== undefined,
  });

  // Photos skipped were left on purpose, so they wait until they're all that's left.
  const left = (decision: ReviewDecision) => photos.filter((photo) => latestDecision(photo) === decision);
  const waiting = left("waiting");
  const rest = waiting.length > 0 ? waiting : left("skipped");

  return {
    undo: {
      label: "Undo",
      shortcut: SHORTCUTS.undoReview,
      run: () => {
        if (!lastStep) return;
        reviewStore.actions.drop(lastStep);
        selectionStore.actions.focus(lastStep.ids[0]!);
        decide({ ids: lastStep.ids, decision: lastStep.before }).catch(() => {
          reviewStore.actions.add(lastStep);
        });
      },
      enabled: batch !== null && lastStep !== undefined,
    },
    remove: decision("Remove", SHORTCUTS.remove, "removed"),
    skip: decision("Skip", SHORTCUTS.skip, "skipped"),
    keep: decision("Keep", SHORTCUTS.keep, "kept"),
    favourite: {
      label: current?.favorite ? "Remove from favourites" : "Favourite",
      shortcut: SHORTCUTS.favourite,
      run: () => {
        if (current) {
          editAssets.mutate({ ids: [current.id], edit: { kind: "favorite", value: !current.favorite } });
        }
      },
      enabled: current !== null,
    },
    previous: move("Previous photo", SHORTCUTS.previous, photos[at - 1]),
    next: move("Next photo", SHORTCUTS.next, photos[at + 1]),
    zoom,
    keepRest: {
      label: `Keep the remaining ${rest.length.toLocaleString()}`,
      run: () => {
        void save(rest, "kept").then(() => selectionStore.actions.clear(), reported);
      },
      enabled: rest.length > 0,
    } satisfies Command,
    goThroughSkipped: {
      label: "Go through skipped photos",
      run: () => {
        const first = photos.find((photo) => decisionOf(photo) === "skipped");
        if (first) selectionStore.actions.focus(first.id);
      },
      enabled: batch !== null && current === null && undecidedIn(batch) > 0,
    } satisfies Command,
  };
}
