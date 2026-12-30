import { MenuCommands } from "@/components/menu/menu-commands";
import { useEditTargets } from "@/hooks/use-edit-targets";
import { useKeyCommands } from "@/hooks/use-key-commands";
import { useSelectionCommands } from "@/hooks/use-selection-commands";
import { useStartReviewCommands } from "@/hooks/use-start-review-commands";
import { useAiEnabled } from "@/lib/api/ai-settings";
import type { Command } from "@/lib/commands";
import { pluralize } from "@/lib/format";

/** For the selected photos, in the grid or large. */
export function PhotoMenu() {
  const { many, ids } = useEditTargets();
  const { photo, ratings, zoomToFit } = useKeyCommands();
  const selected = useSelectionCommands();
  const startReview = useStartReviewCommands();
  const aiEnabled = useAiEnabled();

  const [unrated, ...stars] = ratings.map((command, count): Command =>
    count ? { ...command, label: "★".repeat(count) } : command,
  );

  return (
    <MenuCommands
      heading={many ? pluralize(ids.length, "photo") : undefined}
      sections={[
        [selected.backToGrid, photo.openLarge, zoomToFit],
        [startReview.selection],
        [
          photo.favourite,
          { label: "Rating", submenu: [[...stars.reverse(), ...(unrated ? [unrated] : [])]] },
          photo.addTag,
          {
            label: "Add to collection",
            submenu: [
              selected.addTo.map(({ name, run }) => ({ label: name, run })),
              [{ ...selected.addToNew, label: "New collection…" }],
            ],
          },
          selected.removeFromOpen,
        ],
        [photo.accept, photo.reject],
        aiEnabled ? [selected.suggest] : [],
        [photo.rename, selected.copyIntoVault, selected.reveal],
        [photo.delete],
      ]}
    />
  );
}
