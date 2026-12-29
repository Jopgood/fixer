import { GalleryThumbnailsIcon, LayoutGridIcon } from "lucide-react";

import { ButtonTooltip } from "@/components/ui/button-tooltip";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useReviewCommands } from "@/hooks/use-review-commands";
import { useReviewSearch } from "@/hooks/use-review-search";

const VIEWS = [
  { view: "grid", label: "Grid", Icon: LayoutGridIcon },
  { view: "one", label: "One by one", Icon: GalleryThumbnailsIcon },
] as const;

export function ReviewViewSwitch() {
  const { view } = useReviewSearch();
  const { switchView } = useReviewCommands();

  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      aria-label="How to review"
      value={view}
      onValueChange={(chosen) => {
        if (chosen && chosen !== view) switchView.run();
      }}
    >
      {VIEWS.map(({ view: option, label, Icon }) => (
        <ButtonTooltip
          key={option}
          label={label}
          shortcut={option === view ? undefined : switchView.shortcut}
        >
          <ToggleGroupItem
            value={option}
            aria-label={label}
            // The tooltip's data-state replaces the one the toggle's own styles go by.
            className="h-7 px-2 text-muted-foreground aria-checked:bg-accent aria-checked:text-accent-foreground"
            // Focused, it would take the next arrow key for itself.
            onClick={(event) => event.currentTarget.blur()}
          >
            <Icon />
          </ToggleGroupItem>
        </ButtonTooltip>
      ))}
    </ToggleGroup>
  );
}
