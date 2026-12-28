import type { ReactNode } from "react";

import { Field, FieldLabel } from "@/components/ui/field";
import { cn } from "@/lib/utils";

/** A detail-panel row: the label beside its control, with an optional note after it. */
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
      className="grid grid-cols-[5rem_minmax(0,1fr)_auto] gap-2 has-[textarea]:items-start has-[textarea]:[&>label]:pt-1.5"
    >
      <FieldLabel className="text-xs font-normal text-muted-foreground">{label}</FieldLabel>
      <div className={cn("flex min-w-0 flex-col", !hint && "col-span-2")}>{children}</div>
      {hint}
    </Field>
  );
}
