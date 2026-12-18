import { useHotkeys } from "@tanstack/react-hotkeys";
import { useEffect, useRef, useState } from "react";

import { Loupe } from "@/components/browser/loupe";
import { PresentBar } from "@/components/present/present-bar";
import { useFullscreen } from "@/hooks/use-fullscreen";
import { useZoomCommands } from "@/hooks/use-zoom-commands";
import type { Asset } from "@/lib/api/assets";
import { SHORTCUTS } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { isZoomed } from "@/lib/zoom";
import { uiStore, useUi } from "@/stores/ui-store";

const SLIDE_MS = 6000;
/** Controls hide after the mouse has been still this long. */
const IDLE_MS = 2000;

/**
 * The slideshow itself: ←/→ move, Space pauses, Esc or ⌘P leaves. It holds
 * still while a photo is zoomed in, and starts its count again once back at fit.
 */
export function PresentSlideshow({ assets, startIndex }: { assets: Asset[]; startIndex: number }) {
  const [index, setIndex] = useState(Math.min(startIndex, assets.length - 1));
  const [playing, setPlaying] = useState(true);
  const [awake, setAwake] = useState(true);
  const idleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const zoomed = useUi((s) => isZoomed(s.zoom));
  const zoomCommands = useZoomCommands(true);

  const move = (delta: number) => setIndex((i) => (i + delta + assets.length) % assets.length);
  const close = uiStore.actions.stopPresenting;

  useFullscreen();

  useEffect(() => {
    if (!playing || zoomed || assets.length < 2) return;
    const timer = setTimeout(() => move(1), SLIDE_MS);
    return () => clearTimeout(timer);
  }, [index, playing, zoomed, assets.length]);

  const wake = () => {
    setAwake(true);
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => setAwake(false), IDLE_MS);
  };
  useEffect(() => {
    wake();
    return () => clearTimeout(idleTimer.current);
  }, []);

  useHotkeys([
    { hotkey: SHORTCUTS.back, callback: close },
    { hotkey: SHORTCUTS.present, callback: close },
    { hotkey: SHORTCUTS.next, callback: () => move(1) },
    { hotkey: SHORTCUTS.previous, callback: () => move(-1) },
    { hotkey: SHORTCUTS.playPause, callback: () => setPlaying((p) => !p) },
    ...zoomCommands.map((command) => ({
      hotkey: command.shortcut,
      callback: command.run,
      options: { enabled: command.enabled },
    })),
  ]);

  const asset = assets[index];
  if (!asset) return null;

  return (
    <div
      onMouseMove={wake}
      className={cn("fixed inset-0 z-50 bg-black", !awake && "cursor-none **:cursor-none")}
    >
      <Loupe key={asset.id} asset={asset} className="absolute inset-0 animate-present-in p-10" />
      <PresentBar
        asset={asset}
        position={index + 1}
        count={assets.length}
        playing={playing}
        visible={awake}
        onMove={move}
        onTogglePlay={() => setPlaying((p) => !p)}
        onClose={close}
      />
    </div>
  );
}
