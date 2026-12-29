import { useQueryClient } from "@tanstack/react-query";

import {
  assetsQueryOptions,
  useDecidePhotos,
  useEditAssets,
  type Asset,
  type ReviewDecision,
} from "@/lib/api/assets";
import type { Command, KeyCommand } from "@/lib/commands";
import { reported } from "@/lib/query-client";
import {
  decisionOf,
  firstWaiting,
  leftToDecide,
  nextUndecided,
  tickedTogether,
  undecidedIn,
} from "@/lib/review";
import { SHORTCUTS } from "@/lib/shortcuts";
import { reviewStore, useLastReviewStep, type ReviewStep } from "@/stores/review-store";
import { selectionStore } from "@/stores/selection-store";

import { useReview } from "@/hooks/use-review";
import { useReviewPhotos } from "@/hooks/use-review-photos";
import { useReviewSearch, useUpdateReviewSearch } from "@/hooks/use-review-search";
import { useZoomCommands } from "@/hooks/use-zoom-commands";

const idsOf = (photos: Asset[]) => photos.map((photo) => photo.id);

/** What can be done in the review that's open: its buttons, keys and ⌘K all take them from here. */
export function useReviewCommands() {
  const queryClient = useQueryClient();
  const review = useReview();
  const { batch } = review;
  const { view } = useReviewSearch();
  const updateSearch = useUpdateReviewSearch();
  const { photos, shown, ticked, latestDecision } = useReviewPhotos();
  const inGrid = batch !== null && view === "grid";
  /** The photo shown large. */
  const current = inGrid ? null : review.current;
  const { mutateAsync: decide } = useDecidePhotos();
  const editAssets = useEditAssets();
  const lastStep = useLastReviewStep();
  const zoom = useZoomCommands(current !== null);
  const at = current ? photos.indexOf(current) : -1;

  const save = (chosen: Asset[], decision: ReviewDecision) => {
    const step: ReviewStep = [...new Set(chosen.map(latestDecision))].map((before) => ({
      ids: idsOf(chosen.filter((photo) => latestDecision(photo) === before)),
      decision: before,
    }));
    reviewStore.actions.add(step);
    return decide({ ids: idsOf(chosen), decision }).catch((error: unknown) => {
      reviewStore.actions.drop(step);
      throw error;
    });
  };

  const markTicked = async (decision: ReviewDecision) => {
    const changing = ticked.filter((photo) => latestDecision(photo) !== decision);
    selectionStore.actions.untickAll();
    if (changing.length > 0) await save(changing, decision);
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
    run: () => void (inGrid ? markTicked(value) : mark(value)).catch(reported),
    enabled: inGrid ? ticked.length > 0 : current !== null,
  });

  const move = (label: string, shortcut: KeyCommand["shortcut"], to: Asset | undefined): KeyCommand => ({
    label,
    shortcut,
    run: () => to && selectionStore.actions.focus(to.id),
    enabled: current !== null && to !== undefined,
  });

  const rest = leftToDecide(photos, latestDecision);
  const onlySkipped = rest[0] !== undefined && latestDecision(rest[0]) === "skipped";
  const all = tickedTogether(shown, latestDecision);

  return {
    undo: {
      label: "Undo",
      shortcut: SHORTCUTS.undoReview,
      run: () => {
        if (!lastStep) return;
        reviewStore.actions.drop(lastStep);
        const ids = lastStep.flatMap((undoing) => undoing.ids);
        if (inGrid) selectionStore.actions.tick(ids, true);
        else selectionStore.actions.focus(ids[0]!);
        Promise.all(lastStep.map((undoing) => decide(undoing))).catch(() => {
          reviewStore.actions.add(lastStep);
        });
      },
      enabled: batch !== null && lastStep !== undefined,
    },
    remove: decision("Remove", SHORTCUTS.remove, "removed"),
    skip: decision("Skip", SHORTCUTS.skip, "skipped"),
    keep: decision(
      inGrid && ticked.length > 0 ? `Keep ${ticked.length.toLocaleString()}` : "Keep",
      SHORTCUTS.keep,
      "kept",
    ),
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
      label: onlySkipped
        ? `Keep the ${rest.length.toLocaleString()} skipped`
        : `Keep the remaining ${rest.length.toLocaleString()}`,
      run: () => {
        if (inGrid) selectionStore.actions.untickAll();
        void save(rest, "kept").then(() => !inGrid && selectionStore.actions.clear(), reported);
      },
      enabled: rest.length > 0,
    } satisfies Command,
    goThroughSkipped: {
      label: "Go through skipped photos",
      run: () => {
        const first = photos.find((photo) => decisionOf(photo) === "skipped");
        if (first) selectionStore.actions.focus(first.id);
      },
      enabled: batch !== null && !inGrid && current === null && undecidedIn(batch) > 0,
    } satisfies Command,
    tickAll: {
      label:
        all.length === shown.length
          ? `Select all ${all.length.toLocaleString()}`
          : `Select the ${all.length.toLocaleString()} ${latestDecision(all[0]!) === "skipped" ? "skipped" : "to decide"}`,
      run: () => selectionStore.actions.tick(idsOf(all), true),
      enabled: inGrid && all.length > 0,
    } satisfies Command,
    clear: {
      label: "Clear selection",
      shortcut: SHORTCUTS.back,
      run: selectionStore.actions.untickAll,
      enabled: inGrid && ticked.length > 0,
    },
    switchView: {
      label: inGrid ? "Review one by one" : "Review in a grid",
      shortcut: SHORTCUTS.reviewView,
      run: () => {
        const from = review.current;
        // Back to where it was, unless that photo has been decided since.
        const stays = from && (!inGrid || latestDecision(from) === "waiting");
        const to = stays ? from : photos.find((photo) => latestDecision(photo) === "waiting");
        if (to) selectionStore.actions.focus(to.id);
        else selectionStore.actions.clear();
        void updateSearch({ view: inGrid ? "one" : undefined });
      },
      enabled: batch !== null,
    },
  };
}
