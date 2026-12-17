import type { ReactNode } from "react";

/** The panel's heading: what it shows, and a quieter note on the right. */
export function DetailHeading({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mt-1 mb-1.5 flex items-baseline justify-between gap-2 [overflow-wrap:anywhere]">
      <strong className="text-sm font-semibold">{children}</strong>
      {aside && <span className="text-[11px] text-muted-foreground">{aside}</span>}
    </div>
  );
}
