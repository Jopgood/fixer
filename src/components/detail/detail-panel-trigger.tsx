import { SquareMenuIcon } from "lucide-react";

import { ButtonTooltip } from "@/components/ui/button-tooltip";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { useDetailPanel } from "@/hooks/use-detail-panel";
import { SHORTCUTS } from "@/lib/shortcuts";

export function DetailPanelTrigger() {
  const { open, label } = useDetailPanel();

  return (
    <ButtonTooltip label={label} shortcut={SHORTCUTS.toggleDetails} side="bottom" align="end">
      <SidebarTrigger
        aria-label={label}
        aria-expanded={open}
        variant="outline"
        size="icon-sm"
        className="size-6 rounded-full bg-transparent text-muted-foreground aria-expanded:bg-accent aria-expanded:text-foreground"
      >
        <SquareMenuIcon className="size-3.5" />
      </SidebarTrigger>
    </ButtonTooltip>
  );
}
