import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useReviewCommands } from "@/hooks/use-review-commands";
import { useReviewSearch } from "@/hooks/use-review-search";

const VIEWS = [
  { view: "grid", label: "Grid" },
  { view: "one", label: "One by one" },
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
      {VIEWS.map(({ view, label }) => (
        <ToggleGroupItem
          key={view}
          value={view}
          className="h-7 text-xs"
          // Focused, it would take the next arrow key for itself.
          onClick={(event) => event.currentTarget.blur()}
        >
          {label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
