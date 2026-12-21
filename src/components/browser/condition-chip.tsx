import { FilterChip } from "@/components/browser/filter-chip";
import { FilterValues } from "@/components/browser/filter-values";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useFilterNames } from "@/hooks/use-filter-names";
import { useFilters } from "@/hooks/use-filters";
import { PROPERTY_LABELS } from "@/lib/filter-properties";
import { conditionLabel, type Condition } from "@/lib/filters";

export function ConditionChip({ condition }: { condition: Condition }) {
  const { property } = condition;
  const { flip, remove } = useFilters();
  const { operator, value } = conditionLabel(condition, useFilterNames());

  return (
    <FilterChip {...PROPERTY_LABELS[property]} onRemove={() => remove(property)}>
      {operator && (
        <button
          type="button"
          title={condition.not ? "Change to is" : "Change to is not"}
          onClick={() => flip(property)}
          className="shrink-0 text-muted-foreground"
        >
          {operator}
        </button>
      )}
      <Popover>
        <PopoverTrigger className="max-w-72 truncate" title={value}>
          {value}
        </PopoverTrigger>
        <PopoverContent align="start" sideOffset={6} className="w-60 p-0">
          <FilterValues property={property} focused />
        </PopoverContent>
      </Popover>
    </FilterChip>
  );
}
