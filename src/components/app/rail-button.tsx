import type { RegisterableHotkey } from "@tanstack/react-hotkeys";
import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";

import { Button } from "@/components/ui/button";
import { ButtonTooltip } from "@/components/ui/button-tooltip";
import { cn } from "@/lib/utils";

export function RailButton({
  icon: Icon,
  label,
  shortcut,
  quiet,
  active = false,
  disabled = false,
  className,
  ...props
}: ComponentProps<typeof Button> & {
  icon: LucideIcon;
  label: string;
  shortcut?: RegisterableHotkey;
  /** Keeps the tooltip shut, such as while the button's own popover is open. */
  quiet?: boolean;
  active?: boolean;
}) {
  return (
    <ButtonTooltip label={label} shortcut={shortcut} quiet={quiet} side="right">
      <Button
        variant="ghost"
        size="icon-lg"
        aria-label={label}
        disabled={disabled}
        className={cn(
          "rounded-lg text-muted-foreground hover:text-foreground [&_svg:not([class*='size-'])]:size-4",
          active && "bg-accent text-foreground",
          className,
        )}
        {...props}
      >
        <Icon />
      </Button>
    </ButtonTooltip>
  );
}
