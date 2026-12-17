import { useHotkeys } from "@tanstack/react-hotkeys";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useRef, useState } from "react";

import { Loupe } from "@/components/browser/loupe";
import { PresentBar } from "@/components/present/present-bar";
import type { Asset } from "@/lib/api/assets";
import { SHORTCUTS } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { uiStore } from "@/stores/ui-store";

/** How long each photo stays up while playing. */
const SLIDE_MS = 6000;
/** Controls hide after the mouse has been still this long. */
const IDLE_MS = 2000;

/** The slideshow itself: ←/→ move, Space pauses, Esc or ⌘P leaves. */
export function PresentSlideshow({ assets, startIndex }: { assets: Asset[]; startIndex: number }) {
  const [index, setIndex] = useState(Math.min(startIndex, assets.length - 1));
  const [playing, setPlaying] = useState(true);
  const [awake, setAwake] = useState(true);
  const idleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const move = (delta: number) => setIndex((i) => (i + delta + assets.length) % assets.length);
  const close = uiStore.actions.stopPresenting;

  useEffect(() => {
    const window = getCurrentWindow();
    void window.setFullscreen(true).catch(() => {});
    return () => void window.setFullscreen(false).catch(() => {});
  }, []);

  useEffect(() => {
    if (!playing || assets.length < 2) return;
    const timer = setTimeout(() => move(1), SLIDE_MS);
    return () => clearTimeout(timer);
  }, [index, playing, assets.length]);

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
    { hotkey: "ArrowRight", callback: () => move(1) },
    { hotkey: "ArrowLeft", callback: () => move(-1) },
    { hotkey: "Space", callback: () => setPlaying((p) => !p) },
  ]);

  const asset = assets[index];
  if (!asset) return null;

  return (
    <div onMouseMove={wake} className={cn("fixed inset-0 z-50 bg-black", !awake && "cursor-none")}>
      <Loupe key={asset.id} asset={asset} className="absolute inset-0 p-10 animate-present-in" />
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
