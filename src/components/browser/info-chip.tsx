import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** A fact about a roll or collection, under its title: `Portra 400`, `35mm`. */
export function InfoChip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "h-[26px] gap-1.5 border-input px-2.5 text-xs font-normal text-foreground/85 [&>svg]:size-3",
        className,
      )}
    >
      {children}
    </Badge>
  );
}
