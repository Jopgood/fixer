import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** A kit table cell you type into; it saves when you leave it. */
export function KitTextCell({
  value,
  onChange,
  onCommit,
  placeholder,
  mono,
}: {
  value: string;
  onChange: (value: string) => void;
  onCommit: () => void;
  placeholder?: string;
  mono?: boolean;
}) {
  return (
    <Input
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onCommit}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      className={cn("bg-background dark:bg-background", mono && "font-mono")}
    />
  );
}
