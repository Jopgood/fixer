import { useFormatForDisplay } from "@tanstack/react-hotkeys";
import { Command as CommandPrimitive } from "cmdk";
import { ChevronRightIcon, SearchIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { FilterValues } from "@/components/browser/filter-values";
import {
  Command,
  CommandEmpty,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { Kbd } from "@/components/ui/kbd";
import { PopoverContent } from "@/components/ui/popover";
import { useFilterOptions } from "@/hooks/use-filter-options";
import { useFilters } from "@/hooks/use-filters";
import { GEAR_PROPERTIES, PROPERTY_LABELS } from "@/lib/filter-properties";
import { conditionOn, FILTER_PROPERTIES, type FilterProperty } from "@/lib/filters";
import { SHORTCUTS } from "@/lib/shortcuts";
import { uiStore } from "@/stores/ui-store";

/** Long enough to cross other rows on the way to the submenu without switching it. */
const HOVER_DELAY_MS = 120;
/** The submenu's tallest, to keep it inside the window. */
const SUBMENU_HEIGHT = 350;

type Submenu = { property: FilterProperty; top: number; focused: boolean };

const asProperty = (value: string) => FILTER_PROPERTIES.find((property) => property === value);

/** Properties, each opening its values to the left. Typing also finds values directly. */
export function FilterMenuContent() {
  const [typed, setTyped] = useState("");
  const [highlighted, setHighlighted] = useState("");
  const [submenu, setSubmenu] = useState<Submenu | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const hoverTimer = useRef<number>(undefined);
  const [openedByButton] = useState(() => document.activeElement?.getAttribute("aria-haspopup") === "dialog");
  const { filter, toggle } = useFilters();
  const { properties, optionsFor } = useFilterOptions();
  const formatForDisplay = useFormatForDisplay();
  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);

  const text = typed.trim().toLowerCase();
  const shown = properties.filter((property) => PROPERTY_LABELS[property].label.toLowerCase().includes(text));
  const values = useMemo(
    () =>
      text
        ? properties.flatMap((property) =>
            optionsFor(property, text).map((option) => ({ property, ...option })),
          )
        : [],
    [text, properties, optionsFor],
  );
  const firstGear = shown.find((property) => GEAR_PROPERTIES.includes(property));

  const openSubmenu = (property: FilterProperty, focused: boolean) => {
    window.clearTimeout(hoverTimer.current);
    const content = contentRef.current;
    const row = content?.querySelector(`[data-property="${property}"]`);
    if (!content || !row) return;
    const box = content.getBoundingClientRect();
    const top = Math.min(
      row.getBoundingClientRect().top - box.top,
      window.innerHeight - box.top - SUBMENU_HEIGHT,
    );
    if (!focused) inputRef.current?.focus();
    setHighlighted(property);
    setSubmenu({ property, top, focused });
  };
  const hover = (next: () => void) => {
    window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(next, HOVER_DELAY_MS);
  };
  const back = () => {
    setSubmenu(null);
    inputRef.current?.focus();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") setSubmenu(null);
    const property = asProperty(highlighted);
    if (e.key === "ArrowRight" && !typed && property) {
      e.preventDefault();
      openSubmenu(property, true);
    }
  };

  return (
    <PopoverContent
      ref={contentRef}
      align="end"
      sideOffset={6}
      className="w-60 p-0"
      onEscapeKeyDown={(e) => {
        if (!submenu?.focused) return;
        e.preventDefault();
        back();
      }}
      onCloseAutoFocus={(e) => {
        // Opened from the grid, focus on the button would have Space open the menu again.
        const { searchOpen, presenting } = uiStore.state;
        if (!openedByButton || searchOpen || presenting) e.preventDefault();
      }}
    >
      <Command shouldFilter={false} label="Add filter" value={highlighted} onValueChange={setHighlighted}>
        <div className="flex items-center border-b pr-2">
          <CommandPrimitive.Input
            ref={inputRef}
            value={typed}
            onValueChange={(next) => {
              setTyped(next);
              setSubmenu(null);
            }}
            onKeyDown={onKeyDown}
            placeholder="Add filter…"
            className="h-9 min-w-0 flex-1 bg-transparent px-3 text-xs outline-hidden placeholder:text-muted-foreground"
          />
          <Kbd>{formatForDisplay(SHORTCUTS.filter)}</Kbd>
        </div>
        {/* Keeps the cursor in the field, so the arrow keys still work after a click. */}
        <CommandList className="max-h-[340px] p-1" onMouseDown={(e) => e.preventDefault()}>
          <CommandEmpty className="py-4 text-center text-xs text-muted-foreground">No matches</CommandEmpty>
          {"search".startsWith(text) && (
            <CommandItem
              value="search"
              onSelect={uiStore.actions.openSearch}
              onMouseEnter={() => hover(() => setSubmenu(null))}
              className="text-xs"
            >
              <SearchIcon className="size-3.5" />
              Search…
              <CommandShortcut className="tracking-normal">
                {formatForDisplay(SHORTCUTS.search)}
              </CommandShortcut>
            </CommandItem>
          )}
          {!text && shown.length > 0 && <CommandSeparator className="my-1" />}
          {shown.map((property) => {
            const { label, Icon } = PROPERTY_LABELS[property];
            const chosen = conditionOn(filter, property)?.values.length;
            return [
              !text && property === firstGear && property !== shown[0] && (
                <CommandSeparator key="gear" className="my-1" />
              ),
              <CommandItem
                key={property}
                value={property}
                data-property={property}
                onSelect={() => openSubmenu(property, true)}
                onMouseEnter={() => {
                  if (submenu?.property !== property) hover(() => openSubmenu(property, false));
                }}
                className="text-xs"
              >
                <Icon className="size-3.5" />
                {label}
                <span className="ml-auto text-primary">{chosen}</span>
                <ChevronRightIcon className="size-3" />
              </CommandItem>,
            ];
          })}
          {values.map(({ property, value, label, count }) => {
            const { label: propertyLabel, Icon } = PROPERTY_LABELS[property];
            return (
              <CommandItem
                key={`${property}:${value}`}
                value={`${property}:${value}`}
                onSelect={() => {
                  toggle(property, value);
                  uiStore.actions.setFilterMenuOpen(false);
                }}
                onMouseEnter={() => hover(() => setSubmenu(null))}
                className="text-xs"
              >
                <Icon className="size-3.5" />
                <span className="min-w-0 truncate" title={label}>
                  {label}
                </span>
                <span className="ml-auto shrink-0 text-muted-foreground">
                  {conditionOn(filter, property)?.values.includes(value) ? "On" : propertyLabel}
                </span>
                <span className="text-muted-foreground tabular-nums">{count.toLocaleString()}</span>
              </CommandItem>
            );
          })}
        </CommandList>
      </Command>
      {submenu && (
        <div
          style={{ top: submenu.top }}
          onMouseEnter={() => openSubmenu(submenu.property, true)}
          className="absolute right-full mr-1 w-60 rounded-md border bg-popover shadow-md"
        >
          {/* cmdk moves the cursor into any list it draws; inert keeps a hovered one from taking it. */}
          <div inert={!submenu.focused}>
            <FilterValues
              key={submenu.property}
              property={submenu.property}
              focused={submenu.focused}
              onBack={back}
            />
          </div>
        </div>
      )}
    </PopoverContent>
  );
}
