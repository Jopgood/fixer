import { useEffect, useRef, useState } from "react";
import { Command as CommandPrimitive } from "cmdk";

import { Checkbox } from "@/components/ui/checkbox";
import { Command, CommandEmpty, CommandItem, CommandList } from "@/components/ui/command";
import { useFilterOptions } from "@/hooks/use-filter-options";
import { useFilters } from "@/hooks/use-filters";
import { conditionOn, type FilterProperty } from "@/lib/filters";

type FilterValuesProps = {
  property: FilterProperty;
  /** Take the keyboard. False while the menu only previews this list on hover. */
  focused: boolean;
  /** ← in the empty field: back to the list of properties. */
  onBack?: () => void;
};

/** One property's values as a searchable checklist. */
export function FilterValues({ property, focused, onBack }: FilterValuesProps) {
  const [typed, setTyped] = useState("");
  const { filter, toggle } = useFilters();
  const { optionsFor } = useFilterOptions();
  const inputRef = useRef<HTMLInputElement>(null);
  const chosen = conditionOn(filter, property)?.values ?? [];

  useEffect(() => {
    if (focused) inputRef.current?.focus();
  }, [focused]);

  return (
    <Command shouldFilter={false} label="Filter values">
      <CommandPrimitive.Input
        ref={inputRef}
        value={typed}
        onValueChange={setTyped}
        placeholder={property === "date" ? "Filter, or type 2026-08" : "Filter…"}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" && !typed) onBack?.();
        }}
        className="h-9 border-b bg-transparent px-3 text-xs outline-hidden placeholder:text-muted-foreground"
      />
      {/* Keeps the cursor in the field, so the arrow keys still work after a click. */}
      <CommandList className="p-1" onMouseDown={(e) => e.preventDefault()}>
        <CommandEmpty className="py-4 text-center text-xs text-muted-foreground">
          {property === "date" && !typed ? "Type a date" : "No matches"}
        </CommandEmpty>
        {optionsFor(property, typed).map(({ value, label, count }) => {
          const checked = chosen.includes(value);
          return (
            <CommandItem
              key={value}
              // Never empty, as "No tag" is: cmdk can't highlight an item without a value.
              value={`${property}:${value}`}
              aria-checked={checked}
              onSelect={() => toggle(property, value)}
              className="text-xs"
            >
              <Checkbox
                checked={checked}
                tabIndex={-1}
                aria-hidden
                className="pointer-events-none size-3.5"
              />
              <span className="min-w-0 flex-1 truncate" title={label}>
                {label}
              </span>
              <span className="text-muted-foreground tabular-nums">{count.toLocaleString()}</span>
            </CommandItem>
          );
        })}
      </CommandList>
    </Command>
  );
}
