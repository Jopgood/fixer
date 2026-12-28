import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";

import { FieldRow } from "@/components/field-row";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAutoHeight } from "@/hooks/use-auto-height";
import { useFocusRequest } from "@/hooks/use-focus-request";
import { FALLBACK_TEXT, INLINE_CONTROL } from "@/lib/field-styles";
import { cn } from "@/lib/utils";
import type { FocusTarget } from "@/stores/ui-store";

type Control = HTMLInputElement & HTMLTextAreaElement;

/** The full value as a tooltip, only while it's cut off. */
function showCutOffValue({ currentTarget: field }: MouseEvent<HTMLInputElement>) {
  field.title = field.scrollWidth > field.clientWidth ? field.value || field.placeholder : "";
}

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
  fallback,
  list,
  multiline,
  grow,
  focusTarget,
}: {
  label: string;
  value: string;
  onSave: (value: string) => void;
  /** After the value: where it comes from. */
  hint?: ReactNode;
  placeholder?: string;
  /** The value that applies while this one is empty, shown in its place. */
  fallback?: string;
  list?: string;
  multiline?: boolean;
  /** One line of text that wraps to stay readable when it's long. Can't be used with `list`. */
  grow?: boolean;
  focusTarget?: FocusTarget;
}) {
  const [draft, setDraft] = useState(value);
  const ref = useRef<Control>(null);
  useFocusRequest(focusTarget, ref);
  useAutoHeight(ref, draft, !!grow);

  // A save elsewhere (or another photo) replaces what's shown.
  useEffect(() => {
    setDraft(value);
  }, [value]);

  const control = {
    ref,
    "aria-label": label,
    value: draft,
    placeholder: fallback || placeholder,
    onChange: (e: ChangeEvent<Control>) =>
      setDraft(grow ? e.target.value.replace(/\s*[\r\n]+\s*/g, " ") : e.target.value),
    onBlur: () => {
      if (draft.trim() !== value) onSave(draft.trim());
    },
    onKeyDown: (e: KeyboardEvent<Control>) => {
      if (e.key === "Enter" && !multiline) {
        e.preventDefault();
        e.currentTarget.blur();
      }
      if (e.key === "Escape") {
        setDraft(value);
        const field = e.currentTarget;
        // After the reset renders, so blurring doesn't save the edit.
        requestAnimationFrame(() => field.blur());
      }
    },
  };
  const className = cn(INLINE_CONTROL, fallback && FALLBACK_TEXT);

  return (
    <FieldRow label={label} hint={hint}>
      {multiline ? (
        <Textarea {...control} rows={3} className={cn(className, "field-sizing-fixed resize-y")} />
      ) : grow ? (
        <Textarea
          {...control}
          rows={1}
          spellCheck={false}
          className={cn(className, "min-h-7 resize-none overflow-hidden py-[5px]")}
        />
      ) : (
        <Input
          {...control}
          list={list}
          onMouseEnter={showCutOffValue}
          className={cn(className, "text-ellipsis")}
        />
      )}
    </FieldRow>
  );
}
