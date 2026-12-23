import { MenuCommands } from "@/components/menu/menu-commands";
import { useEditTargets } from "@/hooks/use-edit-targets";
import { useGoToCommands } from "@/hooks/use-go-to-commands";
import { useKeyCommands } from "@/hooks/use-key-commands";
import { useRollsById } from "@/hooks/use-rolls-by-id";
import { useSelectionCommands } from "@/hooks/use-selection-commands";
import { useViewAssets } from "@/hooks/use-view-assets";
import { useAiEnabled } from "@/lib/api/ai-settings";
import type { Command } from "@/lib/commands";
import { pluralize } from "@/lib/format";

/** For the selected photos, in the grid or large. */
export function PhotoMenu() {
  const { view } = useViewAssets();
  const { focused, many, ids } = useEditTargets();
  const { photo, ratings, zoomToFit } = useKeyCommands();
  const selected = useSelectionCommands();
  const goTo = useGoToCommands();
  const rollsById = useRollsById();
  const aiEnabled = useAiEnabled();

  const roll = !many && focused?.rollId ? rollsById.get(focused.rollId) : undefined;
  const inOwnRoll = view?.kind === "roll" && view.rollId === roll?.id;
  const [unrated, ...stars] = ratings.map((command, count): Command =>
    count ? { ...command, label: "★".repeat(count) } : command,
  );

  return (
    <MenuCommands
      heading={many ? pluralize(ids.length, "photo") : undefined}
      sections={[
        [selected.backToGrid, photo.openLarge, zoomToFit],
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
        [photo.rename, ...(roll && !inOwnRoll ? [goTo.roll(roll)] : []), selected.reveal],
      ]}
    />
  );
}
