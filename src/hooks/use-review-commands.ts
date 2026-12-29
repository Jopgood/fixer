import { useRouter } from "@tanstack/react-router";

import { useDecidePhotos, useEditAssets, type Asset, type ReviewDecision } from "@/lib/api/assets";
import type { Command, KeyCommand } from "@/lib/commands";
import { reported } from "@/lib/query-client";
import { firstWaiting, leftToDecide, nextUndecided, tickedTogether } from "@/lib/review";
import type { ReviewView } from "@/lib/review-search";
import { SHORTCUTS } from "@/lib/shortcuts";
import { reviewStore, useLastReviewStep } from "@/stores/review-store";
import { selectionStore, useSelection } from "@/stores/selection-store";

import { useReview } from "@/hooks/use-review";
import { useReviewPhotos } from "@/hooks/use-review-photos";
import { useReviewSearch, useUpdateReviewSearch } from "@/hooks/use-review-search";
import { useSaveDecisions } from "@/hooks/use-save-decisions";
import { useZoomCommands } from "@/hooks/use-zoom-commands";

const VIEWS: { view: ReviewView; label: string }[] = [
  { view: "grid", label: "Review in a grid" },
  { view: "one", label: "Review one by one" },
  { view: "similar", label: "Review in similar groups" },
];

const idsOf = (photos: Asset[]) => photos.map((photo) => photo.id);

/** What can be done in the review that's open: its buttons, keys and ⌘K all take them from here. */
export function useReviewCommands() {
  const router = useRouter();
  const { review, current: lookedAt, savedDecision } = useReview();
  const focusedId = useSelection((s) => s.focusedId);
  const { view } = useReviewSearch();
  const updateSearch = useUpdateReviewSearch();
  const { photos, shown, ticked, ringed, latestDecision } = useReviewPhotos();
  const inGrid = review !== null && view === "grid";
  /** What a decision in the grid is about. */
  const chosen = ringed ? [ringed] : ticked;
  /** The photo shown large. */
  const current = view === "one" ? lookedAt : null;
  const { mutateAsync: decide } = useDecidePhotos();
  const { save, asSaved } = useSaveDecisions();
  const editAssets = useEditAssets();
  const lastStep = useLastReviewStep();
  const zoom = useZoomCommands(current !== null);
  const at = current ? photos.indexOf(current) : -1;

  const markChosen = async (decision: ReviewDecision) => {
    const changing = chosen.filter((photo) => latestDecision(photo) !== decision);
    selectionStore.actions.untickAll();
    const { pathname } = router.state.location;
    await save({ photos: changing, decision }).catch((error: unknown) => {
      const missed = asSaved(changing).filter((photo) => savedDecision(photo) !== decision);
      // Others ticked since are for another decision, and other views select with the same ticks.
      if (router.state.location.pathname === pathname && selectionStore.state.pickedIds.size === 0) {
        selectionStore.actions.tick(idsOf(missed), true);
      }
      throw error;
    });
  };

  const mark = async (decision: ReviewDecision) => {
    if (!current || !review) return;
    const { id } = current;
    const next = nextUndecided(photos, id, latestDecision);
    selectionStore.actions.lookAt(next?.id ?? id);
    if (next) return void save({ photos: [current], decision }).catch(reported);

    // At the end: only once it's saved is it known what's left.
    await save({ photos: [current], decision });
    if (selectionStore.state.focusedId !== id) return;
    selectionStore.actions.lookAt(firstWaiting(asSaved(photos), savedDecision)?.id ?? id);
  };

  const decision = (label: string, shortcut: KeyCommand["shortcut"], value: ReviewDecision): KeyCommand => ({
    label,
    shortcut,
    run: () => void (inGrid ? markChosen(value) : mark(value)).catch(reported),
    // One by one, repeating a decision still moves on to the next photo.
    enabled: inGrid ? chosen.some((photo) => latestDecision(photo) !== value) : current !== null,
  });

  const move = (label: string, shortcut: KeyCommand["shortcut"], to: Asset | undefined): KeyCommand => ({
    label,
    shortcut,
    run: () => to && selectionStore.actions.lookAt(to.id),
    enabled: current !== null && to !== undefined,
  });

  const rest = leftToDecide(photos, latestDecision);
  const onlySkipped = rest[0] !== undefined && latestDecision(rest[0]) === "skipped";
  const all = tickedTogether(shown, latestDecision);

  const nextView = VIEWS[(VIEWS.findIndex((option) => option.view === view) + 1) % VIEWS.length];
  const views = VIEWS.map((option) => ({
    ...option,
    /** Only on the next one along: the key goes round them all. */
    shortcut: option === nextView ? SHORTCUTS.reviewView : undefined,
    run: () => {
      const from = lookedAt;
      // Back to where it was, unless that photo has been decided since.
      const stays = from && (view !== "grid" || latestDecision(from) === "waiting");
      const to = stays ? from : firstWaiting(photos, latestDecision);
      selectionStore.actions.lookAt(to?.id ?? null);
      // Ticks in a group are for that group alone.
      if (view === "similar" || option.view === "similar") selectionStore.actions.untickAll();
      void updateSearch({ view: option.view === "grid" ? undefined : option.view });
    },
    enabled: review !== null && option.view !== view,
  })) satisfies (Command & { view: ReviewView })[];

  return {
    undo: {
      label: "Undo",
      shortcut: SHORTCUTS.undoReview,
      run: () => {
        if (!lastStep) return;
        reviewStore.actions.drop(lastStep);
        const ids = lastStep.flatMap((undoing) => undoing.ids);
        if (inGrid) {
          selectionStore.actions.untickAll();
          // The photo with the ring is chosen as it is, and a tick would stay behind when the ring moves on.
          if (ids.length > 1 || ids[0] !== selectionStore.state.ringedId) {
            selectionStore.actions.tick(ids, true);
          }
        } else {
          selectionStore.actions.lookAt(ids[0]!);
          if (view === "similar") {
            const undone = new Set(ids);
            const kept = photos.filter((photo) => undone.has(photo.id) && latestDecision(photo) === "kept");
            selectionStore.actions.untickAll();
            selectionStore.actions.tick(idsOf(kept), true);
          }
        }
        Promise.all(lastStep.map((undoing) => decide(undoing))).catch(() => {
          reviewStore.actions.add(lastStep);
        });
      },
      enabled: review !== null && lastStep !== undefined,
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
        void save({ photos: rest, decision: "kept" }).catch(reported);
      },
      enabled: rest.length > 0,
    } satisfies Command,
    goThroughSkipped: {
      label: `Go through the ${rest.length.toLocaleString()} skipped`,
      run: () => rest[0] && selectionStore.actions.lookAt(rest[0].id),
      enabled: !inGrid && onlySkipped && !rest.some((photo) => photo.id === focusedId),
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
      enabled: view !== "one" && ticked.length > 0,
    },
    views,
  };
}
