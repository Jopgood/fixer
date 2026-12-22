import type { ReactElement } from "react";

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
}: {
  children: ReactElement;
  count?: number;
  /** Its ghost is under the pointer; this is the outline left behind. */
  dragged?: boolean;
}) {
  return (
    <SidebarMenuItem className={cn(dragged && "rounded-md opacity-50 inset-ring inset-ring-border")}>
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
}
