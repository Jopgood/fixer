import { DateField } from "@/components/date-field";
import { FieldGroup } from "@/components/ui/field";

export type DateRange = { from: string; to: string };

/** When photos were taken: from, to, either or neither. */
export function DateRangeFields({
  value: { from, to },
  onSave,
}: {
  value: DateRange;
  /** Rejects if it wasn't saved. */
  onSave: (change: Partial<DateRange>) => Promise<unknown>;
}) {
  return (
    <FieldGroup className="gap-2">
      <DateField
        label="From"
        value={from}
        onSave={(date) => onSave({ from: date })}
        placeholder="Any time"
        allowTime
        bordered
      />
      <DateField
        label="To"
        value={to}
        onSave={(date) => onSave({ to: date })}
        placeholder="Any time"
        notBefore={from}
        allowTime
        bordered
      />
    </FieldGroup>
  );
}
