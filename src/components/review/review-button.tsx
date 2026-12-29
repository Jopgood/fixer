import { useFormatForDisplay } from "@tanstack/react-hotkeys";
import type { ComponentProps } from "react";

import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import type { KeyCommand } from "@/lib/commands";
import { cn } from "@/lib/utils";

/** A decision's button, with its key on show: a review is mostly done from the keyboard. */
export function ReviewButton({
  command: { label, shortcut, run, enabled },
  variant,
  children,
  ...props
}: Omit<ComponentProps<typeof Button>, "size" | "onClick" | "disabled"> & { command: KeyCommand }) {
  const formatForDisplay = useFormatForDisplay();

  return (
    <Button
      variant={variant}
      size="lg"
      className="h-10"
      disabled={!enabled}
      // Keeps the focus on the photo being decided, so the arrow keys carry on from it.
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => {
        run();
        // Or a key meant for the next photo, such as Space, would press this again.
        event.currentTarget.blur();
      }}
      {...props}
    >
      {children}
      {label}
      <Kbd
        aria-hidden
        className={cn(variant === undefined && "bg-primary-foreground/15 text-primary-foreground")}
      >
        {formatForDisplay(shortcut)}
      </Kbd>
    </Button>
  );
}
