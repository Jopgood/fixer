import type { ComponentProps } from "react";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Radix Select can't hold an empty value, so the empty option travels as this. */
const EMPTY = "__empty__";

/** A Select over fixed options, with `emptyLabel` as the choice that means "none" or "any". */
export function OptionSelect({
  value,
  options,
  onValueChange,
  emptyLabel,
  label,
  className,
  onCloseAutoFocus,
}: {
  value: string;
  options: { value: string; label: string }[];
  onValueChange: (value: string) => void;
  emptyLabel?: string;
  label?: string;
  className?: string;
  onCloseAutoFocus?: ComponentProps<typeof SelectContent>["onCloseAutoFocus"];
}) {
  return (
    <Select value={value || EMPTY} onValueChange={(next) => onValueChange(next === EMPTY ? "" : next)}>
      <SelectTrigger
        size="sm"
        aria-label={label}
        className={className}
        onKeyDown={(event) => {
          // A letter picks an option even while the list is closed, so it isn't the page's shortcut.
          const typed = event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey;
          if (typed) event.stopPropagation();
        }}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent
        onCloseAutoFocus={onCloseAutoFocus}
        onKeyDown={(event) => {
          // Or the Enter that picks an option goes on to press the first button of a dialog it opens.
          if (event.key === "Enter") event.preventDefault();
          // Letters typed to find an option aren't the page's shortcuts.
          event.stopPropagation();
        }}
      >
        {emptyLabel !== undefined && <SelectItem value={EMPTY}>{emptyLabel}</SelectItem>}
        {options.map((option) => (
          <SelectItem className={className} key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
