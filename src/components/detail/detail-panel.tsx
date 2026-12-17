import type { ReactNode } from "react";

import { DigitalDetail } from "@/components/detail/digital-detail";
import { FrameDetail } from "@/components/detail/frame-detail";
import { KitDatalists } from "@/components/detail/kit-datalists";
import { ManyDetail } from "@/components/detail/many-detail";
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
    <aside className="flex w-[300px] flex-none flex-col gap-2.5 overflow-y-auto border-l p-4 select-text">
      <KitDatalists />
      {content}
    </aside>
  );
}
