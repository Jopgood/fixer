import type { ComponentProps } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** One of a row of one-click filters, with how many photos it leaves. */
export function FilterPill({
  pressed,
  count,
  children,
  ...props
}: Omit<ComponentProps<typeof Button>, "variant" | "size" | "className"> & {
  pressed: boolean;
  count: number;
}) {
  return (
    <Button
      variant="outline"
      size="sm"
      aria-pressed={pressed}
      className={cn(
        "rounded-full bg-transparent font-normal text-muted-foreground shadow-none focus-visible:ring-inset dark:bg-transparent",
        pressed && "bg-accent text-foreground dark:bg-accent",
      )}
      {...props}
    >
      {children}
      <span className="text-muted-foreground">{count.toLocaleString()}</span>
    </Button>
  );
}
