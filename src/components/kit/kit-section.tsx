import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";

/** One kit list: its heading and count, the table, and a button to add a row. */
export function KitSection({
  title,
  count,
  addLabel,
  onAdd,
  children,
}: {
  title: string;
  count: number;
  addLabel: string;
  onAdd: () => void;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col items-start gap-2.5">
      <h2 className="mt-3.5 text-xs font-bold text-muted-foreground">
        {title} · {count}
      </h2>
      {children}
      <Button variant="secondary" className="border border-input" onClick={onAdd}>
        {addLabel}
      </Button>
    </section>
  );
}
