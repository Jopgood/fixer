import { PlusIcon } from "lucide-react";
import { useRef } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DETAIL_FIELD_LABELS, type DetailField } from "@/lib/detail-fields";

/** Lists the `fields` a photo has nothing in. `onAdd` runs once the menu is gone, so it can move the focus. */
export function AddDetailMenu({
  fields,
  onAdd,
}: {
  fields: DetailField[];
  onAdd: (field: DetailField) => void;
}) {
  const chosen = useRef<DetailField>(undefined);
  if (fields.length === 0) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="-ml-2 self-start text-muted-foreground">
          <PlusIcon />
          Add detail
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        data-detail-field
        align="start"
        className="min-w-44"
        // The menu may be gone before the key reaches the page's shortcuts, so its own keys stop here.
        onKeyDown={(event) => event.stopPropagation()}
        onEscapeKeyDown={(event) => event.stopPropagation()}
        onCloseAutoFocus={(event) => {
          const field = chosen.current;
          chosen.current = undefined;
          if (!field) return;
          event.preventDefault();
          onAdd(field);
        }}
      >
        <DropdownMenuGroup>
          {fields.map((field) => {
            const { label, Icon } = DETAIL_FIELD_LABELS[field];
            return (
              <DropdownMenuItem key={field} onSelect={() => (chosen.current = field)}>
                <Icon />
                {label}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
