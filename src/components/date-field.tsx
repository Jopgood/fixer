import { CalendarIcon } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";

import { DatePicker } from "@/components/date-picker";
import { FieldRow } from "@/components/field-row";
import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { isBefore, readDate, stepDate } from "@/lib/dates";
import { INLINE_CONTROL } from "@/lib/field-styles";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

/** The first click selects the whole date, so typing replaces it. */
function focusWithoutCaret(e: MouseEvent<HTMLInputElement>) {
  if (document.activeElement === e.currentTarget) return;
  e.preventDefault();
  e.currentTarget.focus();
}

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
  placeholder = "Aug 2026",
  allowTime = false,
  inherited,
  notBefore = "",
  near = notBefore,
}: {
  label: string;
  value: string;
  /** Rejects if the date wasn't saved. */
  onSave: (date: string) => Promise<unknown>;
  hint?: ReactNode;
  placeholder?: string;
  allowTime?: boolean;
  /** The date that applies while this one is empty, as shown to the person. */
  inherited?: string;
  /** The start of the range this date ends. */
  notBefore?: string;
  /** Where the picker opens and missing years come from while this date is empty. */
  near?: string;
}) {
  const [saved, setSaved] = useState(value);
  const [open, setOpen] = useState(false);
  /** What's been typed or picked; null until something is, so a change from elsewhere still shows. */
  const [draft, setDraft] = useState<string | null>(null);
  const [refused, setRefused] = useState<{ text: string; error: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const latestValue = useRef(value);
  const leaving = useRef(false);
  const tabbing = useRef(false);

  // A save elsewhere replaces what's shown.
  useEffect(() => {
    latestValue.current = value;
    setSaved(value);
    setRefused(null);
  }, [value]);

  const shown = refused?.text ?? formatDateTime(saved);
  const reading = readDate(draft ?? shown, { allowTime, near: saved || near });

  const close = () => {
    setOpen(false);
    setDraft(null);
  };

  const finish = (text: string | null) => {
    close();
    if (text === null || text === shown) return;
    const typed = readDate(text, { allowTime, near: saved || near });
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
              placeholder={inherited ?? placeholder}
              className={cn(INLINE_CONTROL, "pr-7 text-ellipsis")}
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
          <CalendarIcon className="pointer-events-none absolute top-2 right-2 size-3 text-muted-foreground opacity-0 group-focus-within/date:opacity-100 group-hover/date:opacity-100" />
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
          onKeyDownCapture={(e) => {
            tabbing.current = e.key === "Tab";
          }}
          onKeyUpCapture={() => {
            tabbing.current = false;
          }}
          onPointerDownCapture={() => {
            tabbing.current = false;
          }}
          onBlur={(e) => {
            if (leaving.current || e.currentTarget.contains(e.relatedTarget)) return;
            // The picker is last in the page, so Tab goes back to the field, and on from there.
            if (tabbing.current) {
              tabbing.current = false;
              inputRef.current?.focus();
            } else if (e.relatedTarget !== inputRef.current) finish(draft);
          }}
        >
          <DatePicker
            reading={reading}
            near={saved || near}
            allowTime={allowTime}
            inherits={!!inherited}
            onPick={pick}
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
