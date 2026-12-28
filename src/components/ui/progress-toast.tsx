import { CheckIcon, XIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ButtonTooltip } from "@/components/ui/button-tooltip";
import { Progress } from "@/components/ui/progress";
import type { ProgressToastProps } from "@/lib/progress-toast";
import { cn } from "@/lib/utils";

/** Rows are one height so the list can slide by a whole row per step. */
const ROW = "1.5rem";

/** Rows shown at once: the step before, the active one, the step after. */
const WINDOW = 3;

/**
 * A short vertical carousel. The active step is full size and the others
 * shrink and fade; the list slides so the active step stays in the middle,
 * except at either end, where the window stops rather than show an empty row.
 * Only an edge with steps hidden past it fades.
 */
function StepList({ steps }: { steps: NonNullable<ProgressToastProps["steps"]> }) {
  const active = Math.max(
    steps.findIndex((step) => step.state === "active"),
    0,
  );
  const rows = Math.min(steps.length, WINDOW);
  const first = Math.min(Math.max(active - 1, 0), steps.length - rows);
  return (
    <div
      className={cn(
        "mt-1 overflow-hidden",
        first > 0 && "mask-t-from-70%",
        first + rows < steps.length && "mask-b-from-70%",
      )}
      style={{ height: `calc(${rows} * ${ROW})` }}
    >
      <ol
        className="transition-transform duration-300 ease-out motion-reduce:transition-none"
        style={{ transform: `translateY(calc(${-first} * ${ROW}))` }}
      >
        {steps.map((step) => (
          <li
            key={step.label}
            aria-current={step.state === "active" ? "step" : undefined}
            style={{ height: ROW }}
            className={cn(
              "flex origin-left items-center gap-2 transition-all duration-300 ease-out motion-reduce:transition-none",
              step.state === "active" ? "text-foreground" : "scale-[0.85] text-muted-foreground opacity-60",
            )}
          >
            <span className="flex size-3 items-center justify-center">
              {step.state === "done" ? (
                <CheckIcon className="size-3 text-primary" />
              ) : (
                <span
                  className={cn("size-1.5 rounded-full", step.state === "active" ? "bg-primary" : "bg-input")}
                />
              )}
            </span>
            {step.label}
            {step.detail && <span className="font-mono text-xs text-muted-foreground">{step.detail}</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function ProgressToast({
  id,
  title,
  detail,
  progress,
  steps,
  action,
}: ProgressToastProps & { id: string }) {
  const percent = progress?.total ? (100 * progress.done) / progress.total : 0;
  return (
    <div className="relative flex w-(--width) items-start gap-3 overflow-hidden rounded-md border border-border bg-popover p-4 text-sm text-popover-foreground shadow-lg">
      <Progress
        value={percent}
        aria-label={title}
        className="absolute inset-x-0 top-0 h-0.5 rounded-none bg-input"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="font-semibold">{title}</div>
        {detail && <div className="text-muted-foreground">{detail}</div>}
        {steps && <StepList steps={steps} />}
      </div>
      {action && (
        <Button variant="outline" size="sm" disabled={action.disabled} onClick={action.onClick}>
          {action.label}
        </Button>
      )}
      <ButtonTooltip label="Close" className="z-[999999999]">
        <button
          type="button"
          aria-label="Close"
          onClick={() => toast.dismiss(id)}
          className="text-muted-foreground hover:text-foreground"
        >
          <XIcon className="size-3.5" />
        </button>
      </ButtonTooltip>
    </div>
  );
}
