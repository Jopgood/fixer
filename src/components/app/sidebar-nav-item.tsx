import type { ReactElement, ReactNode } from "react";

import { CommandContextMenu } from "@/components/menu/command-context-menu";
import { SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

/**
 * A sidebar row around a router `<Link>`. The link marks itself
 * `data-status="active"` on its own page, which is what highlights the row.
 */
export function SidebarNavItem({
  children,
  count,
  dragged = false,
  menu,
}: {
  children: ReactElement;
  count?: number;
  /** Its ghost is under the pointer; this is the outline left behind. */
  dragged?: boolean;
  /** Opens on right-clicking the row. */
  menu?: ReactNode;
}) {
  const row = (
    <SidebarMenuItem
      className={cn(
        "rounded-md -outline-offset-1 outline-primary data-[state=open]:outline",
        dragged && "opacity-50 inset-ring inset-ring-border",
      )}
    >
      <SidebarMenuButton
        asChild
        // WebKit only lets a click or Tab focus a link that has one, and the row shortcuts need focus.
        tabIndex={0}
        className={cn(
          "h-7 gap-2.5 px-2.5 text-sidebar-foreground data-[status=active]:bg-sidebar-accent data-[status=active]:text-sidebar-accent-foreground [&>svg]:size-3.5 [&>svg]:text-muted-foreground",
          // The count is positioned over the row, so the label has to leave room for it.
          count !== undefined && "pr-13",
        )}
      >
        {children}
      </SidebarMenuButton>
      {count !== undefined && (
        <SidebarMenuBadge className="font-normal text-muted-foreground">
          {count.toLocaleString()}
        </SidebarMenuBadge>
      )}
    </SidebarMenuItem>
  );
  // Wrapped even with no menu: a row gains one while it has focus, and must not remount.
  return (
    <CommandContextMenu content={menu} disabled={!menu}>
      {row}
    </CommandContextMenu>
  );
}
