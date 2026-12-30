import type { ReactNode } from "react";

import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";

/** Something Fixer keeps, and the button that clears it. */
export function StorageRow({
  title,
  path,
  note,
  children,
}: {
  title: string;
  path?: string;
  note: string;
  children?: ReactNode;
}) {
  return (
    <Item size="sm" role="listitem">
      <ItemContent>
        <ItemTitle>{title}</ItemTitle>
        {path && <p className="font-mono text-[11px] wrap-anywhere text-muted-foreground">{path}</p>}
        <ItemDescription className="text-[11px]">{note}</ItemDescription>
      </ItemContent>
      {children && <ItemActions>{children}</ItemActions>}
    </Item>
  );
}
