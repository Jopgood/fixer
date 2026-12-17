import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { STOCK_KINDS } from "@/lib/film";

/** Radix Select can't hold an empty value; an unsaid type travels as this. */
const NONE = "__none__";

/** A film stock's type: colour negative, B&W, slide, or not said. */
export function StockKindCell({ value, onValueChange }: { value: string; onValueChange: (value: string) => void }) {
  return (
    <Select value={value || NONE} onValueChange={(next) => onValueChange(next === NONE ? "" : next)}>
      <SelectTrigger size="sm" className="h-7 w-full bg-background dark:bg-background">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {STOCK_KINDS.map((kind) => (
          <SelectItem key={kind || NONE} value={kind || NONE}>
            {kind || "—"}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
