import { useFormatForDisplay } from "@tanstack/react-hotkeys";
import { SquareMenuIcon } from "lucide-react";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useDetailPanel } from "@/hooks/use-detail-panel";
import { SHORTCUTS } from "@/lib/shortcuts";

export function DetailPanelTrigger() {
  const { open, label } = useDetailPanel();
  const formatForDisplay = useFormatForDisplay();

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <SidebarTrigger
          aria-label={label}
          aria-expanded={open}
          variant="outline"
          size="icon-sm"
          className="size-6 rounded-full bg-transparent text-muted-foreground aria-expanded:bg-accent aria-expanded:text-foreground"
        >
          <SquareMenuIcon className="size-3.5" />
        </SidebarTrigger>
      </TooltipTrigger>
      <TooltipContent side="bottom" align="end">
        {label} ({formatForDisplay(SHORTCUTS.toggleDetails)})
      </TooltipContent>
    </Tooltip>
  );
}
