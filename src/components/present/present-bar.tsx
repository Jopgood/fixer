import { ArrowLeftIcon, ArrowRightIcon, PauseIcon, PlayIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { Asset } from "@/lib/api/assets";
import { displayName } from "@/lib/format";
import { cn } from "@/lib/utils";

const controlClass = "bg-panel/80";

/** Present mode's caption and controls, along the bottom; shown while the mouse moves. */
export function PresentBar({
  asset,
  position,
  count,
  playing,
  visible,
  onMove,
  onTogglePlay,
  onClose,
}: {
  asset: Asset;
  position: number;
  count: number;
  playing: boolean;
  visible: boolean;
  onMove: (delta: number) => void;
  onTogglePlay: () => void;
  onClose: () => void;
}) {
  const date = asset.shotDate ?? asset.capturedAt?.slice(0, 10);
  const details = [asset.frameNo != null && `Frame ${asset.frameNo}`, date].filter(Boolean).join(" · ");

  return (
    <div
      className={cn(
        "absolute inset-x-0 bottom-0 flex items-center gap-2 bg-linear-to-b from-transparent to-black/70 px-6 py-4 opacity-0 transition-opacity duration-300",
        visible && "opacity-100",
      )}
    >
      <div className="flex flex-col gap-0.5">
        <b>{displayName(asset)}</b>
        <span className="font-mono text-[11px] text-muted-foreground">{details}</span>
      </div>
      <span className="flex-1" />
      <span className="font-mono text-muted-foreground">
        {position} / {count}
      </span>
      <Button
        variant="outline"
        size="icon"
        className={controlClass}
        title="Previous (←)"
        onClick={() => onMove(-1)}
      >
        <ArrowLeftIcon />
      </Button>
      <Button variant="outline" className={controlClass} title="Play or pause (Space)" onClick={onTogglePlay}>
        {playing ? <PauseIcon /> : <PlayIcon />}
        {playing ? "Pause" : "Play"}
      </Button>
      <Button
        variant="outline"
        size="icon"
        className={controlClass}
        title="Next (→)"
        onClick={() => onMove(1)}
      >
        <ArrowRightIcon />
      </Button>
      <Button variant="outline" className={controlClass} title="Leave (Esc)" onClick={onClose}>
        Done
      </Button>
    </div>
  );
}
