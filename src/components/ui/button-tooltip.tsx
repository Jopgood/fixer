import { useFormatForDisplay, type RegisterableHotkey } from "@tanstack/react-hotkeys";
import * as React from "react";

import { Kbd } from "@/components/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/**
 * Not in shadcn: its tooltip around one button, with the button's shortcut.
 * An icon-only button still needs its own `aria-label`.
 */
function ButtonTooltip({
  label,
  shortcut,
  quiet = false,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof TooltipContent>, "children"> & {
  label: string;
  shortcut?: RegisterableHotkey;
  /** Keeps the tooltip shut, such as while the button's own menu is open. */
  quiet?: boolean;
  children: React.ReactElement<{ disabled?: boolean }>;
}) {
  const formatForDisplay = useFormatForDisplay();
  const [open, setOpen] = React.useState(false);
  if (quiet && open) setOpen(false);

  // Wrapping a focused button replaces it, so its blur never closes the tooltip.
  const disabled = !!children.props.disabled;
  const [wasDisabled, setWasDisabled] = React.useState(disabled);
  if (disabled !== wasDisabled) {
    setWasDisabled(disabled);
    setOpen(false);
  }

  return (
    // Hoverable, it would stay open over the control above it and take its clicks.
    <Tooltip open={open} onOpenChange={setOpen} disableHoverableContent>
      <TooltipTrigger
        asChild
        onFocus={(event) => {
          // Focus handed back by a closing menu, dialog or window comes from nowhere; Tab comes from a control.
          if (!event.relatedTarget) event.preventDefault();
        }}
      >
        {/* A disabled button gets no hover events. */}
        {disabled ? <span className="inline-flex">{children}</span> : children}
      </TooltipTrigger>
      <TooltipContent
        className={cn("flex max-w-xs items-center gap-2 wrap-anywhere", shortcut && "pr-1.5", className)}
        {...props}
      >
        {label}
        {shortcut && <Kbd>{formatForDisplay(shortcut)}</Kbd>}
      </TooltipContent>
    </Tooltip>
  );
}

export { ButtonTooltip };
