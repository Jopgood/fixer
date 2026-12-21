import type { ReactElement } from "react";

import { SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

/**
 * A sidebar row around a router `<Link>`. The link marks itself
 * `data-status="active"` on its own page, which is what highlights the row.
 */
export function SidebarNavItem({ children, count }: { children: ReactElement; count?: number }) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        asChild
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
