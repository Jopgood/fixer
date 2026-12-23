import { XIcon } from "lucide-react";
import type { ReactNode } from "react";

import { CommandContextMenu } from "@/components/menu/command-context-menu";
import { Badge } from "@/components/ui/badge";
import { ButtonTooltip } from "@/components/ui/button-tooltip";

/** A chip with a × to take it off: a tag, or a collection a photo is in. */
export function RemovableBadge({
  children,
  title,
  removeLabel,
  onRemove,
  menu,
}: {
  children: ReactNode;
  title?: string;
  removeLabel: string;
  onRemove: () => void;
  /** Opens on right-clicking the chip. */
  menu: ReactNode;
}) {
  return (
    <CommandContextMenu content={menu}>
      <Badge variant="outline" className="h-[22px] border-input px-2 font-normal">
        <span title={title}>{children}</span>
        <ButtonTooltip label={removeLabel}>
          <button
            type="button"
            aria-label={removeLabel}
            onClick={onRemove}
            className="-mr-0.5 text-muted-foreground hover:text-foreground"
          >
            <XIcon className="size-3" />
          </button>
        </ButtonTooltip>
      </Badge>
    </CommandContextMenu>
  );
}
