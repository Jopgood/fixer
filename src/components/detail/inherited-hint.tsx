import { XIcon } from "lucide-react";

/**
 * Under a frame field's label: "from roll" while the frame inherits the
 * value, or "this frame ×" when it has its own, × going back to the roll's.
 */
export function InheritedHint({ own, onClear }: { own: boolean; onClear: () => void }) {
  if (!own) return <>from roll</>;
  return (
    <span className="inline-flex items-center gap-1">
      this frame
      <button
        type="button"
        title="Use the roll's value"
        onClick={onClear}
        className="text-muted-foreground hover:text-foreground"
      >
        <XIcon className="size-3" />
      </button>
    </span>
  );
}
