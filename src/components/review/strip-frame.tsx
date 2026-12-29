import type { Asset } from "@/lib/api/assets";
import { fileSrc } from "@/lib/tauri";
import { cn } from "@/lib/utils";

/** A small photo in a `Strip`, with a word under it. */
export function StripFrame({
  photo,
  label,
  caption,
  current,
  dimmed = false,
  stacked = false,
  onClick,
}: {
  photo: Asset;
  /** Read out in place of the caption. */
  label: string;
  caption: string;
  current: boolean;
  dimmed?: boolean;
  /** Stands for several photos. */
  stacked?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-current={current || undefined}
      aria-label={label}
      onClick={onClick}
      className="group flex w-full flex-col items-center gap-1.5 outline-none"
    >
      <span className="relative h-[54px] w-[81px]">
        {stacked && (
          <span
            aria-hidden
            className="absolute inset-0 translate-x-1 -translate-y-1 rounded border border-background bg-muted-foreground/40"
          />
        )}
        <span
          className={cn(
            "relative block size-full overflow-hidden rounded bg-muted group-focus-visible:ring-[3px] group-focus-visible:ring-ring/50",
            current && "outline-2 outline-offset-2 outline-primary",
          )}
        >
          {photo.thumb && (
            <img
              src={fileSrc(photo.thumb)}
              alt=""
              decoding="async"
              draggable={false}
              className={cn("size-full object-cover", dimmed && "opacity-35")}
            />
          )}
        </span>
      </span>
      <span aria-hidden className="h-4 text-[11px] text-muted-foreground">
        {caption}
      </span>
    </button>
  );
}
