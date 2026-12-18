import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Not in shadcn: a 0-5 star rating, in the same style. Clicking the current
 * rating again clears it, as the number keys do.
 */
function Rating({
  value,
  onValueChange,
  max = 5,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "onChange"> & {
  value: number;
  onValueChange: (value: number) => void;
  max?: number;
}) {
  const [hovered, setHovered] = React.useState(0);
  const shown = hovered || value;

  return (
    <div
      data-slot="rating"
      role="radiogroup"
      className={cn("flex items-center gap-0.5", className)}
      onMouseLeave={() => setHovered(0)}
      {...props}
    >
      {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={n === value}
          aria-label={`${n} ${n === 1 ? "star" : "stars"}`}
          title={`${n} (key ${n})`}
          data-on={n <= shown}
          onMouseEnter={() => setHovered(n)}
          onClick={() => onValueChange(n === value ? 0 : n)}
          className="px-0.5 text-[15px] leading-none text-input transition-colors outline-none focus-visible:text-primary data-[on=true]:text-primary"
        >
          ★
        </button>
      ))}
    </div>
  );
}

export { Rating };
