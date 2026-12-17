import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from "react";

import { FieldRow } from "@/components/field-row";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useFocusRequest } from "@/hooks/use-focus-request";
import { INLINE_CONTROL } from "@/lib/field-styles";
import { cn } from "@/lib/utils";
import type { FocusTarget } from "@/stores/ui-store";

type Control = HTMLInputElement & HTMLTextAreaElement;

/**
 * A detail-panel field that saves itself on blur or Return, only if the
 * trimmed value changed. Escape puts back what was saved.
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
}: {
  label: string;
  value: string;
  onSave: (value: string) => void;
  /** Under the label: where the value comes from ("from roll"). */
  hint?: ReactNode;
  placeholder?: string;
  list?: string;
  mono?: boolean;
  multiline?: boolean;
  focusTarget?: FocusTarget;
}) {
  const [draft, setDraft] = useState(value);
  const ref = useRef<Control>(null);
  useFocusRequest(focusTarget, ref);

  // A save elsewhere (or another photo) replaces what's shown.
  useEffect(() => {
    setDraft(value);
  }, [value]);

  const control = {
    ref,
    value: draft,
    placeholder,
    onChange: (e: ChangeEvent<Control>) => setDraft(e.target.value),
    onBlur: () => {
      if (draft.trim() !== value) onSave(draft.trim());
    },
    onKeyDown: (e: KeyboardEvent<Control>) => {
      if (e.key === "Enter" && !multiline) e.currentTarget.blur();
      if (e.key === "Escape") {
        setDraft(value);
        const field = e.currentTarget;
        // After the reset renders, so blurring doesn't save the edit.
        requestAnimationFrame(() => field.blur());
      }
    },
  };
  const className = cn(INLINE_CONTROL, mono && "font-mono");

  return (
    <FieldRow label={label} hint={hint}>
      {multiline ? (
        <Textarea {...control} rows={3} className={cn(className, "field-sizing-fixed min-h-0 resize-y")} />
      ) : (
        <Input {...control} list={list} className={className} />
      )}
    </FieldRow>
  );
}
