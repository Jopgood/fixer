import type { ComponentProps } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** A year, month or day in the date picker. `within` marks the one being looked inside. */
export function DatePart({
  chosen,
  within,
  className,
  ...props
}: { chosen: boolean; within?: boolean } & ComponentProps<typeof Button>) {
  return (
    <Button
      variant={chosen ? "default" : "ghost"}
      // The text field and its arrow keys do all of this from the keyboard.
      tabIndex={-1}
      aria-pressed={chosen}
      className={cn("px-0 font-normal", within && !chosen && "bg-accent dark:bg-accent", className)}
      {...props}
    />
  );
}
