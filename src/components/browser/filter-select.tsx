import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

/** Radix Select can't hold an empty value, so "any" travels as this instead. */
const ANY = "__any__";

export type FilterOption = { value: string; label: string };

/** One picker in the filter bar. Moss-edged while it's narrowing the grid. */
export function FilterSelect({
  anyLabel,
  value,
  options,
  onValueChange,
}: {
  anyLabel: string;
  value: string;
  options: FilterOption[];
  onValueChange: (value: string) => void;
}) {
  return (
    <Select value={value || ANY} onValueChange={(next) => onValueChange(next === ANY ? "" : next)}>
      <SelectTrigger size="sm" aria-label={anyLabel} className={cn("bg-panel dark:bg-panel", value && "border-primary")}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ANY}>{anyLabel}</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
