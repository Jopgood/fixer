import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type Fact = { label: string; value: ReactNode; source?: string; mono?: boolean };

/** Read-only facts under the fields: EXIF, or what a frame takes from its roll. */
export function DetailFacts({ facts }: { facts: Fact[] }) {
  return (
    <dl className="mt-1.5 grid grid-cols-[5rem_1fr] gap-x-2 gap-y-2.5 text-xs">
      {facts.map((fact) => (
        <div key={fact.label} className="contents">
          <dt className="text-muted-foreground">{fact.label}</dt>
          <dd className={cn(fact.mono && "font-mono")}>
            {fact.value || "—"}{" "}
            {fact.source && <span className="text-[11px] text-muted-foreground">{fact.source}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
