import type { Asset, ReviewDecision } from "@/lib/api/assets";
import { dropIntoBin } from "@/lib/bin-animation";
import type { Command } from "@/lib/commands";
import { reported } from "@/lib/query-client";
import { selectionStore } from "@/stores/selection-store";

import { useSaveDecisions } from "@/hooks/use-save-decisions";
import { useSimilarGroups } from "@/hooks/use-similar-groups";

/** What can be done with the group of similar photos that's open. */
export function useSimilarCommands() {
  const { deciding, groups, at, group, sharpest, ticked, unticked } = useSimilarGroups();
  const { save } = useSaveDecisions();
  const all = group?.photos ?? [];

  /** Every photo in the group is decided at once, then it's on to the next group. */
  const decide = (...decided: { photos: Asset[]; decision: ReviewDecision }[]) => {
    // Skipped photos can be skipped again, so going back to the first would never end.
    const next = groups[at + 1] ?? (deciding === "waiting" && at > 0 ? groups[0] : undefined);
    void save(...decided).catch(reported);
    // Undo can have ticked photos in several groups.
    if (next) {
      selectionStore.actions.tick(
        next.photos.map((photo) => photo.id),
        false,
      );
    }
    selectionStore.actions.lookAt(next?.photos[0]?.id ?? null);
  };

  return {
    keepTicked: {
      label:
        ticked.length === 0
          ? "Choose at least one"
          : unticked.length === 0
            ? `Keep all ${ticked.length.toLocaleString()}`
            : `Keep ${ticked.length.toLocaleString()}, remove ${unticked.length.toLocaleString()}`,
      run: () => {
        dropIntoBin(unticked.map((photo) => photo.id));
        decide({ photos: ticked, decision: "kept" }, { photos: unticked, decision: "removed" });
      },
      enabled: ticked.length > 0,
    },
    keepTickedForNow: {
      label: `Keep ${ticked.length.toLocaleString()}, decide the rest later`,
      run: () => decide({ photos: ticked, decision: "kept" }, { photos: unticked, decision: "skipped" }),
      enabled: ticked.length > 0 && unticked.length > 0,
    },
    tickSharpest: {
      label: "Only the sharpest",
      run: () => {
        if (!sharpest) return;
        selectionStore.actions.untickAll();
        selectionStore.actions.tick([sharpest.id], true);
      },
      enabled: sharpest !== undefined,
    },
    keepGroup: {
      label: `Keep all ${all.length.toLocaleString()}`,
      run: () => decide({ photos: all, decision: "kept" }),
      // With all of them ticked, the main button says the same.
      enabled: all.length > 0 && unticked.length > 0,
    },
    leaveGroup: {
      label: "Leave this group",
      run: () => decide({ photos: all, decision: "skipped" }),
      enabled: all.length > 0,
    },
  } satisfies Record<string, Command>;
}
