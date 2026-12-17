import type { ReactNode } from "react";

import { Field, FieldLabel } from "@/components/ui/field";

/** A label and a control side by side, matching AutosaveField's columns. */
export function FieldRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Field orientation="horizontal" className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2">
      <FieldLabel className="text-xs font-normal text-muted-foreground">{label}</FieldLabel>
      {children}
    </Field>
  );
}
