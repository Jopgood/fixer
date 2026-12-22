import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useState } from "react";

import { DatePart } from "@/components/date-part";
import { Button } from "@/components/ui/button";
import { ButtonTooltip } from "@/components/ui/button-tooltip";
import { Input } from "@/components/ui/input";
import {
  dateParts,
  daysInMonth,
  MONTHS,
  toPartialDate,
  weekdayIndex,
  joinTime,
  type DateParts,
  type DateReading,
} from "@/lib/dates";
import { focusWithoutCaret } from "@/lib/focus";
import { formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function precisionLabel({ year, month, day, time }: DateParts) {
  if (!year) return "";
  if (!month) return "year only";
  if (!day) return "month only";
  return time ? "day and time" : WEEKDAYS[weekdayIndex(year, month, day)];
}

/**
 * How the typed date was understood, over a year, month and day to pick from,
 * stopping at whichever is known. Picking what's already chosen goes back to
 * the part above it.
 */
export function DatePicker({
  reading,
  near,
  allowTime,
  inherits,
  onPick,
  onType,
  onClear,
  onDone,
}: {
  reading: DateReading;
  near: string;
  allowTime: boolean;
  inherits: boolean;
  onPick: (date: string) => void;
  /** The whole date as text, which may not be a date yet. */
  onType: (text: string) => void;
  onClear: () => void;
  onDone: () => void;
}) {
  // Holds the day while the time beside it can't be read yet.
  const [typing, setTyping] = useState<{ day: string; time: string } | null>(null);
  const date = reading.date ?? typing?.day ?? "";
  const chosen = dateParts(date);
  const start = dateParts(date || near);

  // The arrows look at another year without choosing it, until the date changes.
  const [browsed, setBrowsed] = useState({ date, year: 0 });
  const year = (browsed.date === date && browsed.year) || start.year || new Date().getFullYear();
  const month = start.year === year ? start.month : undefined;
  const inYear = chosen.year === year;
  const look = (by: number) => setBrowsed({ date, year: year + by });

  const alternative = reading.date === null ? undefined : reading.alternative;
  const pick = (picked: string) => {
    setTyping(null);
    onPick(picked);
  };
  const pickDay = (day: number) => {
    if (inYear && chosen.day === day) return pick(toPartialDate(year, month));
    pick(toPartialDate(year, month, day) + (chosen.time && `T${chosen.time}`));
  };

  return (
    <div className="text-xs">
      <div aria-live="polite" className="border-b px-3 py-2.5">
        <div className="flex items-baseline justify-between gap-2">
          {reading.date === null ? (
            <span className="text-destructive">{reading.error}</span>
          ) : (
            <span className={cn(date ? "font-semibold" : "text-muted-foreground")}>
              {date ? formatDateTime(date) : inherits ? "Same as the roll" : "No date"}
            </span>
          )}
          <span className="whitespace-nowrap text-muted-foreground">{precisionLabel(chosen)}</span>
        </div>
        {alternative && (
          <Button
            variant="link"
            size="xs"
            tabIndex={-1}
            className="h-5 px-0"
            onClick={() => pick(alternative)}
          >
            or did you mean {formatDateTime(alternative)}?
          </Button>
        )}
      </div>

      <div className="p-2.5">
        <div className="flex items-center gap-1 pb-1.5">
          <ButtonTooltip label="Previous year">
            <Button
              variant="ghost"
              size="icon"
              tabIndex={-1}
              aria-label="Previous year"
              onClick={() => look(-1)}
            >
              <ChevronLeftIcon />
            </Button>
          </ButtonTooltip>
          <DatePart
            chosen={inYear && !chosen.month}
            within
            className="flex-1 font-semibold"
            onClick={() => pick(String(year))}
          >
            {year}
          </DatePart>
          <ButtonTooltip label="Next year">
            <Button variant="ghost" size="icon" tabIndex={-1} aria-label="Next year" onClick={() => look(1)}>
              <ChevronRightIcon />
            </Button>
          </ButtonTooltip>
        </div>
        <div className="grid grid-cols-6 gap-0.5">
          {MONTHS.map((name, i) => {
            const alone = inYear && chosen.month === i + 1 && !chosen.day;
            return (
              <DatePart
                key={name}
                chosen={alone}
                within={month === i + 1}
                onClick={() => pick(toPartialDate(year, alone ? undefined : i + 1))}
              >
                {name}
              </DatePart>
            );
          })}
        </div>
        {month && (
          <div className="mt-2 grid grid-cols-7 gap-0.5 border-t pt-2 text-center">
            {WEEKDAYS.map((name) => (
              <span key={name} aria-hidden className="text-[11px] text-muted-foreground">
                {name[0]}
              </span>
            ))}
            {Array.from({ length: daysInMonth(year, month) }, (_, i) => (
              <DatePart
                key={i}
                chosen={inYear && chosen.day === i + 1}
                aria-label={formatDateTime(toPartialDate(year, month, i + 1))}
                style={i === 0 ? { gridColumnStart: weekdayIndex(year, month, 1) + 1 } : undefined}
                onClick={() => pickDay(i + 1)}
              >
                {i + 1}
              </DatePart>
            ))}
          </div>
        )}
        {allowTime && chosen.day && (
          <label className="mt-2 flex items-center justify-between border-t pt-2 text-muted-foreground">
            Time, if you know it
            <Input
              value={typing?.time ?? chosen.time}
              placeholder="hh:mm"
              autoComplete="off"
              spellCheck={false}
              className="w-20 text-right text-foreground"
              onMouseDown={focusWithoutCaret}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => {
                const day = date.slice(0, 10);
                setTyping({ day, time: e.target.value });
                onType(joinTime(formatDate(day), e.target.value));
              }}
              onBlur={() => setTyping(null)}
            />
          </label>
        )}
      </div>

      <div className="flex justify-between border-t px-2 py-1.5">
        <Button variant="ghost" size="sm" tabIndex={-1} className="text-muted-foreground" onClick={onClear}>
          {inherits ? "Use the roll’s date" : "Clear"}
        </Button>
        <Button size="sm" tabIndex={-1} onClick={onDone}>
          Done
        </Button>
      </div>
    </div>
  );
}
