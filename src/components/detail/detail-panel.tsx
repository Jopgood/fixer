import type { ReactNode } from "react";

import { DigitalDetail } from "@/components/detail/digital-detail";
import { FrameDetail } from "@/components/detail/frame-detail";
import { KitDatalists } from "@/components/detail/kit-datalists";
import { ManyDetail } from "@/components/detail/many-detail";
import { Sidebar, SidebarContent } from "@/components/ui/sidebar";
import { useEditTargets } from "@/hooks/use-edit-targets";

/**
 * The right-hand panel: the selection if there is one (several photos, a
 * film frame, or a digital photo), otherwise `idle`, the roll or collection
 * being viewed.
 */
export function DetailPanel({ idle }: { idle?: ReactNode }) {
  const { focused, many, targets } = useEditTargets();

  const content = many ? (
    <ManyDetail assets={targets} />
  ) : focused?.rollId ? (
    <FrameDetail key={focused.id} asset={focused} />
  ) : focused ? (
    <DigitalDetail key={focused.id} asset={focused} />
  ) : (
    (idle ?? <p className="text-[11px] text-muted-foreground">Select a photo or a roll.</p>)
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
