import type { ReactNode } from "react";

import { KitDatalists } from "@/components/detail/kit-datalists";
import { ManyDetail } from "@/components/detail/many-detail";
import { PhotoDetail } from "@/components/detail/photo-detail";
import { Sidebar, SidebarContent } from "@/components/ui/sidebar";
import { useEditTargets } from "@/hooks/use-edit-targets";

/**
 * The right-hand panel: the selected photo or photos, otherwise `idle`, the
 * collection being viewed.
 */
export function DetailPanel({ idle }: { idle?: ReactNode }) {
  const { focused, many, targets } = useEditTargets();

  const content = many ? (
    // Text left in a field by one selection must not carry over to the next.
    <ManyDetail key={targets.map((asset) => asset.id).join()} assets={targets} />
  ) : focused ? (
    <PhotoDetail key={focused.id} asset={focused} />
  ) : (
    (idle ?? <p className="text-[11px] text-muted-foreground">Select a photo.</p>)
  );

  return (
    <Sidebar
      side="right"
      variant="floating"
      role="complementary"
      aria-label="Details"
      className="pt-0 pl-0 [&>[data-slot=sidebar-inner]]:overflow-hidden [&>[data-slot=sidebar-inner]]:bg-popover"
    >
      <SidebarContent className="gap-2.5 p-4 text-foreground select-text">
        <KitDatalists />
        {content}
      </SidebarContent>
    </Sidebar>
  );
}
