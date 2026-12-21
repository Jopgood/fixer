import type { RegisterableHotkey } from "@tanstack/react-hotkeys";
import type { LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ButtonTooltip } from "@/components/ui/button-tooltip";
import { cn } from "@/lib/utils";

export function RailButton({
  icon: Icon,
  label,
  shortcut,
  onClick,
  active = false,
  disabled = false,
}: {
  icon: LucideIcon;
  label: string;
  shortcut?: RegisterableHotkey;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <ButtonTooltip label={label} shortcut={shortcut} side="right">
      <Button
        variant="ghost"
        size="icon-lg"
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
        className={cn(
          "rounded-lg text-muted-foreground hover:text-foreground [&_svg:not([class*='size-'])]:size-4",
          active && "bg-accent text-foreground",
        )}
      >
        <Icon />
      </Button>
    </ButtonTooltip>
  );
}
