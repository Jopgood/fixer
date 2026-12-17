import { useMemo } from "react";

import { Button } from "@/components/ui/button";
import { useBrowseSearch, useUpdateBrowseSearch } from "@/hooks/use-browse-search";
import { useAssets } from "@/lib/api/assets";
import { useReviewSuggestions } from "@/lib/api/suggestions";
import { pluralize } from "@/lib/format";
import { suggestionGroups, type SuggestionGroup } from "@/lib/views";
import { cn } from "@/lib/utils";
import { selectionStore } from "@/stores/selection-store";

/**
 * The Suggestions queue: one row per suggested tag or place. Accept or
 * reject a whole group at once, or open it to go frame by frame.
 */
export function SuggestionGroups() {
  const assets = useAssets();
  const groups = useMemo(() => suggestionGroups(assets), [assets]);
  const { group: openGroup } = useBrowseSearch();
  const updateSearch = useUpdateBrowseSearch();
  const reviewSuggestions = useReviewSuggestions();
  const review = (accept: boolean, group: SuggestionGroup) =>
    reviewSuggestions.mutate({ ids: group.ids, accept, pick: group });

  const toggle = (key: string) => {
    selectionStore.actions.clear();
    void updateSearch({ group: openGroup === key ? undefined : key });
  };

  return (
    <div className="flex max-w-[560px] flex-col gap-0.5">
      <p className="mb-1.5 text-[11px] text-muted-foreground">
        Frames with suggestions waiting. Accept or reject a whole group here, or select a frame to go one by
        one (A accepts, ⇧A rejects).
      </p>
      {groups.map((group) => (
        <div
          key={group.key}
          className={cn(
            "flex items-center gap-3.5 rounded-md px-2 py-1 hover:bg-accent",
            openGroup === group.key && "bg-accent",
          )}
        >
          <button type="button" className="flex-1 text-left" onClick={() => toggle(group.key)}>
            {group.kind === "place" ? `${group.value}?` : group.value}{" "}
            <span className="text-muted-foreground">· {pluralize(group.ids.length, "frame")}</span>
          </button>
          <Button
            variant="link"
            size="xs"
            className="text-muted-foreground"
            onClick={() => review(true, group)}
          >
            Accept all
          </Button>
          <Button
            variant="link"
            size="xs"
            className="text-muted-foreground"
            onClick={() => review(false, group)}
          >
            Reject all
          </Button>
        </div>
      ))}
    </div>
  );
}
