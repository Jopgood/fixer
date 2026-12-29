import { GalleryThumbnailsIcon, LayersIcon, LayoutGridIcon } from "lucide-react";

import { ButtonTooltip } from "@/components/ui/button-tooltip";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useReviewCommands } from "@/hooks/use-review-commands";
import { useReviewSearch } from "@/hooks/use-review-search";

const OPTIONS = {
  grid: { label: "Grid", Icon: LayoutGridIcon },
  one: { label: "One by one", Icon: GalleryThumbnailsIcon },
  similar: { label: "Similar groups", Icon: LayersIcon },
};

export function ReviewViewSwitch() {
  const { view: current } = useReviewSearch();
  const { views } = useReviewCommands();

  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      aria-label="How to review"
      value={current}
      onValueChange={(chosen) => views.find(({ view, enabled }) => view === chosen && enabled)?.run()}
    >
      {views.map(({ view, shortcut }) => {
        const { label, Icon } = OPTIONS[view];
        return (
          <ButtonTooltip key={view} label={label} shortcut={shortcut}>
            <ToggleGroupItem
              value={view}
              aria-label={label}
              // The tooltip's data-state replaces the one the toggle's own styles go by.
              className="h-7 px-2 text-muted-foreground aria-checked:bg-accent aria-checked:text-accent-foreground"
              // Focused, it would take the next arrow key for itself.
              onClick={(event) => event.currentTarget.blur()}
            >
              <Icon />
            </ToggleGroupItem>
          </ButtonTooltip>
        );
      })}
    </ToggleGroup>
  );
}
