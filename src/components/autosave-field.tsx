import { useEffect, useRef, useState, type ReactNode } from "react";

import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useFocusRequest } from "@/hooks/use-focus-request";
import { cn } from "@/lib/utils";
import type { FocusTarget } from "@/stores/ui-store";

type AutosaveFieldProps = {
  label: string;
  value: string;
  onSave: (value: string) => void;
  /** Under the label: where the value comes from ("from roll"). */
  hint?: ReactNode;
  placeholder?: string;
  /** A `<datalist>` id to offer values from. */
  list?: string;
  mono?: boolean;
  multiline?: boolean;
  /** Lets a shortcut or command put the cursor here. */
  focusTarget?: FocusTarget;
};

/**
 * A labelled field in the detail panel that saves itself: on blur or Return,
 * and only if the trimmed value changed. Escape puts back what was saved.
 * It looks like plain text until hovered or focused.
 */
export function AutosaveField({
  label,
  value,
  onSave,
  hint,
  placeholder,
  list,
  mono,
  multiline,
  focusTarget,
}: AutosaveFieldProps) {
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  useFocusRequest(focusTarget, ref);

  // A save elsewhere (or another photo) replaces what's shown.
  useEffect(() => {
    setDraft(value);
  }, [value]);

  const save = () => {
    if (draft.trim() !== value) onSave(draft.trim());
  };

  const controlClass = cn(
    "-ml-2 w-[calc(100%+0.5rem)] border-transparent bg-transparent shadow-none hover:border-input dark:bg-transparent",
    mono && "font-mono",
  );

  return (
    <Field orientation="horizontal" className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2">
      <FieldLabel className="flex flex-col items-start gap-0 text-xs font-normal text-muted-foreground">
        {label}
        {hint && <span className="text-[11px] text-primary">{hint}</span>}
      </FieldLabel>
      {multiline ? (
        <Textarea
          ref={ref}
          rows={3}
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={save}
          className={cn(controlClass, "field-sizing-fixed min-h-0 resize-y")}
        />
      ) : (
        <Input
          ref={ref}
          value={draft}
          list={list}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              setDraft(value);
              const input = e.currentTarget;
              // After the reset renders, so blurring doesn't save the edit.
              requestAnimationFrame(() => input.blur());
            }
          }}
          className={controlClass}
        />
      )}
    </Field>
  );
}
