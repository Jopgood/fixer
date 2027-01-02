import { useNavigate, useParams } from "@tanstack/react-router";

import { useCollections } from "@/lib/api/collections";
import { useSavedViews } from "@/lib/api/saved-views";
import { useSources } from "@/lib/api/sources";
import type { Command, CommandGroup } from "@/lib/commands";
import { SHORTCUTS } from "@/lib/shortcuts";

import { useAllPhotos } from "@/hooks/use-all-photos";
import { useFilters } from "@/hooks/use-filters";
import { useCloseVault } from "@/hooks/use-close-vault";
import { useDeletedCommands } from "@/hooks/use-deleted-commands";
import { useEditTargets } from "@/hooks/use-edit-targets";
import { useGoToCollection } from "@/hooks/use-go-to-collection";
import { useKeyCommands } from "@/hooks/use-key-commands";
import { useLibraryCommands } from "@/hooks/use-library-commands";
import { useCheckForUpdates } from "@/hooks/use-check-for-updates";
import { useCheckVault } from "@/hooks/use-check-vault";
import { useRebuild } from "@/hooks/use-rebuild";
import { useReplaceCommand } from "@/hooks/use-replace-command";
import { useRestart } from "@/hooks/use-restart";
import { useFinishReview } from "@/hooks/use-finish-review";
import { useReview } from "@/hooks/use-review";
import { useReviewCommands } from "@/hooks/use-review-commands";
import { useSavedViewCommands } from "@/hooks/use-saved-view-commands";
import { useSimilarCommands } from "@/hooks/use-similar-commands";
import { useSelectionCommands } from "@/hooks/use-selection-commands";
import { useSourceCommands } from "@/hooks/use-source-commands";
import { useStartReviewCommands } from "@/hooks/use-start-review-commands";
import { useViewAssets } from "@/hooks/use-view-assets";

/**
 * Everything the ⌘K menu offers right now. What's selected and which view
 * is open decide what's on the list; every shortcut also appears here.
 */
export function useCommands(): CommandGroup[] {
  const navigate = useNavigate();
  const collections = useCollections();
  const sources = useSources();
  const allPhotos = useAllPhotos();
  const savedViews = useSavedViews();
  const viewCommands = useSavedViewCommands();
  const sourceCommands = useSourceCommands();
  const { sourceId } = useParams({ strict: false });
  const openSource = sources.find(({ id }) => id === sourceId);
  const { view } = useViewAssets();
  const { focused } = useEditTargets();
  const selected = useSelectionCommands();
  const goToCollection = useGoToCollection();
  const keyed = useKeyCommands();
  const deleted = useDeletedCommands();
  const filters = useFilters();
  const { reviews: open, review: openReview } = useReview();
  const { done } = useFinishReview();
  const startReview = useStartReviewCommands();
  const { zoom: reviewZoom, views: reviewViews, ...review } = useReviewCommands();
  const similar = useSimilarCommands();
  const { importFolder, addSource, stopImport, newCollection } = useLibraryCommands();
  const rebuild = useRebuild();
  const checkVault = useCheckVault();
  const closeVault = useCloseVault();
  const checkForUpdates = useCheckForUpdates();
  const { canRestart, restart } = useRestart();

  const reviews: Command[] = [
    {
      label: "Finish this review",
      run: () => openReview && done(openReview),
      enabled: openReview !== null,
    },
    startReview.selection,
    startReview.inViewNamed,
    ...open
      .filter((other) => other !== openReview)
      .map(({ id, name }) => ({
        label: `Continue review: ${name}`,
        run: () => void navigate({ to: "/review/$reviewId", params: { reviewId: id } }),
      })),
  ];

  const selection: Command[] = focused
    ? [
        ...keyed.selection,
        selected.backToGrid,
        ...selected.addTo.map(({ name, run }) => ({
          label: `Add to ${name}`,
          shortcut: SHORTCUTS.addToCollection,
          run,
        })),
        selected.addToNew,
        selected.removeFromOpen,
        selected.copyIntoVault,
        selected.reveal,
        keyed.photo.delete,
      ]
    : [deleted.restore, deleted.deleteForGood, deleted.deleteOriginal];

  const ai: Command[] = [selected.suggest, selected.suggestAgain];

  const clearFilters: Command = {
    label: "Clear filters",
    run: filters.clear,
    enabled: view !== null && view.kind !== "saved" && filters.active,
  };

  const openView = view?.kind === "saved" ? savedViews.find(({ id }) => id === view.viewId) : undefined;
  const openViewCommands: Command[] = [
    viewCommands.saveNew,
    viewCommands.edit,
    viewCommands.saveEdit,
    viewCommands.cancelEdit,
    ...(openView
      ? [{ ...viewCommands.of(openView).rename, label: "Rename view…" }, viewCommands.of(openView).delete]
      : []),
  ];

  const replaceCopies = useReplaceCommand(openSource);
  const openSourceCommands = openSource && sourceCommands(openSource);

  const library: Command[] = [
    ...(openSourceCommands
      ? [
          replaceCopies,
          { ...openSourceCommands.reveal, label: "Show source in Finder" },
          {
            ...openSourceCommands.remove,
            label: openSource.linked ? `Disconnect ${openSource.name}…` : `Remove source ${openSource.name}…`,
          },
        ]
      : []),
    stopImport,
    importFolder,
    addSource,
    ...sources.map((source) => ({ ...sourceCommands(source).sync, label: `Sync ${source.name}` })),
    newCollection,
    { label: "Check vault for changes", run: () => void checkVault() },
    { label: "Rebuild index", shortcut: SHORTCUTS.rebuildIndex, run: () => void rebuild() },
    { label: "Close vault", run: () => void closeVault() },
  ];

  const updates: Command[] = [
    { label: "Restart to update", run: restart, enabled: canRestart },
    { label: "Check for updates", run: () => void checkForUpdates() },
  ];

  const goTo: Command[] = [
    { label: "Go to All photos", run: allPhotos.open },
    { label: "Go to Favourites", run: () => void navigate({ to: "/favourites" }) },
    { label: "Go to To review", run: () => void navigate({ to: "/review" }) },
    { label: "Open Suggestions", run: () => void navigate({ to: "/suggestions" }) },
    ...sources.map((source) => sourceCommands(source).goTo),
    ...savedViews.map((saved) => viewCommands.of(saved).goTo),
    ...collections.map(goToCollection),
    { label: "Go to Recently Deleted", run: () => void navigate({ to: "/deleted" }) },
    { label: "Go to Kit", run: () => void navigate({ to: "/kit" }) },
    { label: "Settings", run: () => void navigate({ to: "/settings" }) },
  ];

  return [
    {
      heading: "Review",
      commands: [
        ...Object.values(similar),
        ...Object.values(review),
        ...reviewViews,
        ...reviewZoom,
        ...reviews,
      ],
    },
    { heading: "Selection", commands: selection },
    { heading: "View", commands: [...keyed.viewing, clearFilters, ...openViewCommands] },
    { heading: "AI", commands: ai },
    { heading: "Library", commands: library },
    { heading: "Go to", commands: goTo },
    { heading: "Updates", commands: updates },
  ]
    .map((group) => ({ ...group, commands: group.commands.filter((command) => command.enabled !== false) }))
    .filter((group) => group.commands.length > 0);
}
