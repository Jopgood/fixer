import { FilterChip } from "@/components/browser/filter-chip";
import { FilterValues } from "@/components/browser/filter-values";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useFilterNames } from "@/hooks/use-filter-names";
import { useFilters } from "@/hooks/use-filters";
import { PROPERTY_LABELS } from "@/lib/filter-properties";
import { conditionLabel, type Condition } from "@/lib/filters";
import { uiStore, useUi } from "@/stores/ui-store";

export function ConditionChip({ condition, index }: { condition: Condition; index: number }) {
  const { property } = condition;
  const { flip, remove } = useFilters();
  const open = useUi((s) => s.editedFilter?.condition.property === property);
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
      <Popover
        open={open}
        onOpenChange={(next) => uiStore.actions.editFilter(next ? { condition, index } : null)}
      >
        <PopoverTrigger className="max-w-72 truncate" title={value}>
          {value || <span className="text-muted-foreground">…</span>}
        </PopoverTrigger>
        <PopoverContent
          align="start"
          sideOffset={6}
          className="w-60 p-0"
          onCloseAutoFocus={(e) => {
            // On the chip, focus would have Space open it again instead of pausing the slideshow.
            if (uiStore.state.presenting) e.preventDefault();
          }}
        >
          <FilterValues property={property} focused />
        </PopoverContent>
      </Popover>
    </FilterChip>
  );
}
