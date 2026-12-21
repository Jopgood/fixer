import type { LucideIcon } from "lucide-react";
import { XIcon } from "lucide-react";
import type { ReactNode } from "react";

import { ButtonTooltip } from "@/components/ui/button-tooltip";

/** One applied filter: its name, the parts that change it, and a button to remove it. */
export function FilterChip({
  Icon,
  label,
  children,
  onRemove,
}: {
  Icon: LucideIcon;
  label: string;
  children: ReactNode;
  onRemove: () => void;
}) {
  return (
    <div className="flex h-6 max-w-full min-w-0 items-stretch divide-x rounded-md border text-xs [&_button]:px-2 [&_button]:outline-none [&_button]:hover:bg-accent [&_button]:focus-visible:bg-accent">
      <span className="flex shrink-0 items-center gap-1.5 px-2 text-muted-foreground">
        <Icon className="size-3" />
        {label}
      </span>
      {children}
      <ButtonTooltip label={`Remove ${label} filter`}>
        <button
          type="button"
          aria-label={`Remove ${label} filter`}
          onClick={onRemove}
          className="shrink-0 text-muted-foreground hover:text-foreground"
        >
          <XIcon className="size-3" />
        </button>
      </ButtonTooltip>
    </div>
  );
}
