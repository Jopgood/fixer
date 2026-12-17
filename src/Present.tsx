import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useRef, useState } from "react";
import type { Asset } from "./api";
import Loupe from "./Loupe";

const STEP_MS = 6000;

/** Full-screen slideshow. ←/→ move, Space pauses, Esc leaves. */
export default function Present({ list, start, onClose }: { list: Asset[]; start: number; onClose: () => void }) {
  const [i, setI] = useState(Math.min(start, list.length - 1));
  const [playing, setPlaying] = useState(true);
  const [awake, setAwake] = useState(true); // controls show on mouse move, hide when still
  const idle = useRef(0);
  const move = (d: number) => setI((n) => (n + d + list.length) % list.length);

  useEffect(() => {
    const w = getCurrentWindow();
    w.setFullscreen(true).catch(() => {});
    return () => { w.setFullscreen(false).catch(() => {}); };
  }, []);
  useEffect(() => {
    if (!playing || list.length < 2) return;
    const t = setTimeout(() => move(1), STEP_MS);
    return () => clearTimeout(t);
  }, [i, playing, list.length]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.stopImmediatePropagation(); e.preventDefault();
      if (e.key === "Escape" || (e.metaKey && e.key.toLowerCase() === "p")) onClose();
      else if (e.key === "ArrowRight") move(1);
      else if (e.key === "ArrowLeft") move(-1);
      else if (e.key === " ") setPlaying((p) => !p);
    };
    window.addEventListener("keydown", onKey, true); // capture: the library's keys stay quiet
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  const wake = () => { setAwake(true); clearTimeout(idle.current); idle.current = setTimeout(() => setAwake(false), 2000); };
  useEffect(() => { wake(); return () => clearTimeout(idle.current); }, []);

  const a = list[i];
  if (!a) return null;
  const date = a.shotDate ?? a.capturedAt?.slice(0, 10);
  return (
    <div className={"present" + (awake ? " awake" : "")} onMouseMove={wake}>
      <Loupe key={a.id} a={a} className="present-photo" />
      <div className="present-bar">
        <div className="present-caption">
          <b>{a.title || a.originalFilename}</b>
          <span className="mono">{[a.frameNo != null && `Frame ${a.frameNo}`, date].filter(Boolean).join(" · ")}</span>
        </div>
        <span className="spacer" />
        <span className="mono muted">{i + 1} / {list.length}</span>
        <button onClick={() => move(-1)} title="Previous (←)">←</button>
        <button onClick={() => setPlaying((p) => !p)} title="Play or pause (Space)">{playing ? "Pause" : "Play"}</button>
        <button onClick={() => move(1)} title="Next (→)">→</button>
        <button onClick={onClose} title="Leave (Esc)">Done</button>
      </div>
    </div>
  );
}
