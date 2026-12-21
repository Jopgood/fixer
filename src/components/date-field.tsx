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
  onSave: (date: string) => void;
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
  /** What's being typed; null while the field isn't being edited. */
  const [draft, setDraft] = useState<string | null>(null);
  const [refused, setRefused] = useState<{ text: string; error: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);

  // A save elsewhere replaces what's shown.
  useEffect(() => {
    setSaved(value);
    setRefused(null);
  }, [value]);

  const open = draft !== null;
  const shown = refused?.text ?? formatDateTime(saved);
  const reading = readDate(draft ?? shown, { allowTime, near: saved || near });

  const finish = (text: string) => {
    setDraft(null);
    if (text === shown) return;
    const typed = readDate(text, { allowTime, near: saved || near });
    if (typed.date === null) {
      setRefused({ text, error: typed.error });
      return;
    }
    setRefused(null);
    setSaved(typed.date);
    if (typed.date !== value) onSave(typed.date);
  };

  /** Give up focus, saving `text`, or nothing when it's null. */
  const leave = (text: string | null) => {
    if (text !== null) finish(text);
    else {
      setDraft(null);
      setRefused(null);
    }
    leaving.current = true;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    leaving.current = false;
  };

  // The picker is still on screen while it fades out; a click then changes nothing.
  const edit = (text: string) => setDraft((current) => (current === null ? null : text));

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      leave(draft);
    }
    if (e.key === "Escape") leave(null);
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
                setDraft((current) => current ?? shown);
                e.currentTarget.select();
              }}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={(e) => {
                if (!leaving.current && !contentRef.current?.contains(e.relatedTarget))
                  finish(draft ?? shown);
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
          onBlur={(e) => {
            const stays = e.currentTarget.contains(e.relatedTarget) || e.relatedTarget === inputRef.current;
            if (!leaving.current && !stays) finish(draft ?? shown);
          }}
        >
          <DatePicker
            reading={reading}
            near={saved || near}
            allowTime={allowTime}
            inherits={!!inherited}
            onPick={(date) => edit(formatDateTime(date))}
            onClear={() => leave("")}
            onDone={() => leave(draft)}
          />
        </PopoverContent>
      </Popover>
    </FieldRow>
  );
}
