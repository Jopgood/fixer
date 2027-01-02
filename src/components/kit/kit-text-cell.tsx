import { useEffect, useState } from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * A kit table cell you type into; it saves when you leave it, if it changed.
 * What's typed stays here until then, so the kit reloading can't undo it.
 */
export function KitTextCell({
  value,
  onSave,
  format = (typed) => typed.trim(),
  placeholder,
  mono,
}: {
  value: string;
  onSave: (value: string) => void;
  /** Tidies what was typed before it's saved. */
  format?: (typed: string) => string;
  placeholder?: string;
  mono?: boolean;
}) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  return (
    <Input
      value={draft}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        const next = format(draft);
        setDraft(next);
        if (next !== value) onSave(next);
      }}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      className={cn("bg-background", mono && "font-mono")}
    />
  );
}
