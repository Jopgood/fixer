import type { ReactNode } from "react";

import { Field, FieldLabel } from "@/components/ui/field";

/** A detail-panel row: the label (with an optional note under it) beside its control. */
export function FieldRow({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Field
      orientation="horizontal"
      className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2 has-[textarea]:items-start has-[textarea]:[&>label]:pt-1.5"
    >
      <FieldLabel className="flex flex-col items-start gap-0 text-xs font-normal text-muted-foreground">
        {label}
        {hint && <span className="text-[11px] text-primary">{hint}</span>}
      </FieldLabel>
      {children}
    </Field>
  );
}
