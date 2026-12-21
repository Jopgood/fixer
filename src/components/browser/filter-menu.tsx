import { useFormatForDisplay } from "@tanstack/react-hotkeys";
import { ListFilterIcon } from "lucide-react";

import { FilterMenuContent } from "@/components/browser/filter-menu-content";
import { Button } from "@/components/ui/button";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import { useBrowseSearch } from "@/hooks/use-browse-search";
import { SHORTCUTS } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { uiStore, useUi } from "@/stores/ui-store";

/** The round button after the quick filters, and the menu it opens. */
export function FilterMenu() {
  const open = useUi((s) => s.filterMenuOpen);
  const { filter } = useBrowseSearch();
  const formatForDisplay = useFormatForDisplay();

  return (
    <Popover open={open} onOpenChange={uiStore.actions.setFilterMenuOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Filter"
          title={`Filter (${formatForDisplay(SHORTCUTS.filter)})`}
          className={cn(
            "rounded-full bg-transparent text-muted-foreground data-[state=open]:bg-accent",
            filter.length > 0 && "border-primary text-primary hover:text-primary",
          )}
        >
          <ListFilterIcon className="size-3.5" />
        </Button>
      </PopoverTrigger>
      {/* Mounted per opening, so each starts from an empty field. */}
      {open && <FilterMenuContent />}
    </Popover>
  );
}
