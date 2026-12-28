import { CalendarIcon } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { DatePicker } from "@/components/date-picker";
import { FieldRow } from "@/components/field-row";
import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { useFocusRequest } from "@/hooks/use-focus-request";
import { isBefore, readDate, stepDate } from "@/lib/dates";
import { FALLBACK_TEXT, INLINE_CONTROL } from "@/lib/field-styles";
import { focusWithoutCaret } from "@/lib/focus";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { FocusTarget } from "@/stores/ui-store";

/**
 * A date to type or pick, as precise as the person knows it. Leaving the
 * field or Return saves it, Escape puts back what was saved. Text that isn't
 * a date is kept, unsaved, with the reason under it.
 */
export function DateField({
  label,
  value,
  onSave,
  hint,
  placeholder = "e.g. Aug 2026",
  fallback = "",
  allowTime = false,
  focusTarget,
  notBefore = "",
  bordered = false,
}: {
  label: string;
  value: string;
  /** Rejects if the date wasn't saved. */
  onSave: (date: string) => Promise<unknown>;
  hint?: ReactNode;
  placeholder?: string;
  /** The date that applies while this one is empty, shown in its place. */
  fallback?: string;
  allowTime?: boolean;
  focusTarget?: FocusTarget;
  /** The start of the range this date ends. */
  notBefore?: string;
  /** Looks like a form field at rest, not like text in a detail panel. */
  bordered?: boolean;
}) {
  const [saved, setSaved] = useState(value);
  const [open, setOpen] = useState(false);
  /** What's been typed or picked; null until something is, so a change from elsewhere still shows. */
  const [draft, setDraft] = useState<string | null>(null);
  const [refused, setRefused] = useState<{ text: string; error: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useFocusRequest(focusTarget, inputRef);
  const contentRef = useRef<HTMLDivElement>(null);
  const latestValue = useRef(value);
  const leaving = useRef(false);

  // A save elsewhere replaces what's shown.
  useEffect(() => {
    latestValue.current = value;
    setSaved(value);
    setRefused(null);
  }, [value]);

  /** Where the picker opens and missing years come from. */
  const near = saved || fallback || notBefore;
  const shown = refused?.text ?? formatDateTime(saved);
  const reading = readDate(draft ?? shown, { allowTime, near });

  const close = () => {
    setOpen(false);
    setDraft(null);
  };

  const finish = (text: string | null) => {
    close();
    if (text === null || text === shown) return;
    const typed = readDate(text, { allowTime, near });
    if (typed.date === null) {
      setRefused({ text, error: typed.error });
      return;
    }
    const { date } = typed;
    setRefused(null);
    if (date === saved) return;
    setSaved(date);
    onSave(date).catch(() => setSaved((current) => (current === date ? latestValue.current : current)));
  };

  const cancel = () => {
    close();
    setRefused(null);
  };

  /** Give up focus after `finish` or `cancel`, without the blur saving again. */
  const leave = () => {
    leaving.current = true;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    leaving.current = false;
  };

  // The picker is still on screen while it fades out; a click then changes nothing.
  const edit = (text: string) => {
    if (open) setDraft(text);
  };

  const pick = (date: string) => {
    // Without a day the time box goes away, and focus would go with it.
    if (date.length < 10 && contentRef.current?.contains(document.activeElement)) inputRef.current?.focus();
    edit(formatDateTime(date));
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      finish(draft);
      leave();
    }
    if (e.key === "Escape") {
      cancel();
      leave();
    }
  };

  const problem = open ? null : refused ? `${refused.error}. Not saved.` : null;
  const early = !open && !refused && !!saved && !!notBefore && isBefore(saved, notBefore);

  return (
    <FieldRow label={label} hint={hint}>
      <Popover open={open}>
        <div className="group/date relative min-w-0 self-start">
          <PopoverAnchor asChild>
            <Input
              ref={inputRef}
              aria-label={label}
              aria-invalid={!!problem}
              autoComplete="off"
              spellCheck={false}
              value={draft ?? shown}
              placeholder={formatDateTime(fallback) || placeholder}
              className={cn(!bordered && INLINE_CONTROL, "pr-7 text-ellipsis", fallback && FALLBACK_TEXT)}
              onMouseDown={focusWithoutCaret}
              onFocus={(e) => {
                setOpen(true);
                e.currentTarget.select();
              }}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={(e) => {
                if (!leaving.current && !contentRef.current?.contains(e.relatedTarget)) finish(draft);
              }}
              onKeyDown={(e) => {
                onKeyDown(e);
                if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
                e.preventDefault();
                if (reading.date) edit(formatDateTime(stepDate(reading.date, e.key === "ArrowUp" ? 1 : -1)));
              }}
            />
          </PopoverAnchor>
          <CalendarIcon
            className={cn(
              "pointer-events-none absolute top-2 right-2 size-3 text-muted-foreground",
              !bordered && "opacity-0 group-focus-within/date:opacity-100 group-hover/date:opacity-100",
            )}
          />
          {(problem || early) && (
            <p
              role="status"
              className={cn("pt-1 text-[11px]", problem ? "text-destructive" : "text-muted-foreground")}
            >
              {problem ?? "Before the start date"}
            </p>
          )}
        </div>
        <PopoverContent
          ref={contentRef}
          data-detail-field
          align="end"
          collisionPadding={8}
          aria-label={`Pick a date for ${label}`}
          className="w-66 p-0"
          // Focus stays in the text field, whose blur closes this.
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          onMouseDown={(e) => {
            if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
          }}
          onKeyDown={onKeyDown}
          // The picker is last in the page: left to WebKit, Tab would take focus out of the page.
          onKeyDownCapture={(e) => {
            if (e.key !== "Tab") return;
            e.preventDefault();
            e.stopPropagation();
            inputRef.current?.focus();
          }}
          onBlur={(e) => {
            if (leaving.current || e.currentTarget.contains(e.relatedTarget)) return;
            if (e.relatedTarget !== inputRef.current) finish(draft);
          }}
        >
          <DatePicker
            reading={reading}
            near={near}
            allowTime={allowTime}
            onPick={pick}
            onType={edit}
            onClear={() => {
              finish("");
              leave();
            }}
            onDone={() => {
              finish(draft);
              leave();
            }}
          />
        </PopoverContent>
      </Popover>
    </FieldRow>
  );
}
