import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import { useVirtualizer } from "@tanstack/react-virtual";
import { importFolder, listAssets, rebuildIndex, toggleFavorite, type Asset, type Vault } from "./api";

const CELL = 180; // column width incl. gap
const GAP = 6;
const LABEL = 20;

const Heart = () => (
  <svg className="heart" viewBox="0 0 16 16" width="14" height="14" aria-label="Favourite">
    <path fill="currentColor" d="M8 14.5S1.5 10.4 1.5 6A3.5 3.5 0 0 1 8 4.3 3.5 3.5 0 0 1 14.5 6C14.5 10.4 8 14.5 8 14.5Z" />
  </svg>
);

const Tile = memo(function Tile(p: { a: Asset; index: number; selected: boolean; onSelect: (i: number) => void }) {
  const { a } = p;
  return (
    <div className="tile" onClick={() => p.onSelect(p.index)}>
      <div className={"thumb" + (p.selected ? " selected" : "")}>
        {a.thumb && <img src={convertFileSrc(a.thumb)} alt="" loading="lazy" decoding="async" draggable={false} />}
        {a.favorite && <Heart />}
      </div>
      <div className="name mono" title={a.originalFilename}>{a.originalFilename}</div>
    </div>
  );
});

export default function Library({ vault, onClose }: { vault: Vault; onClose: () => void }) {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [width, setWidth] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  const reload = useCallback(() => listAssets().then(setAssets).catch((e) => setError(String(e))), []);
  useEffect(() => { reload(); }, [reload]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const cols = Math.max(1, Math.floor(width / CELL));
  const rows = Math.ceil(assets.length / cols);
  const virt = useVirtualizer({
    count: rows,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 170 + LABEL + GAP,
    overscan: 4,
  });

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(null); setNotice(null);
    try { await fn(); } catch (e) { setError(String(e)); } finally { setBusy(false); setProgress(null); }
  };

  const doImport = () => run(async () => {
    const dir = await open({ directory: true, title: "Choose a folder of photos to import" });
    if (typeof dir !== "string") return;
    const unlisten = await listen<{ done: number; total: number }>("import-progress", (e) => setProgress(e.payload));
    try {
      const r = await importFolder(dir);
      const parts = [`Imported ${r.imported}`, `${r.duplicates} duplicates skipped`, `${r.videos} videos skipped`, `${r.other} other files skipped`];
      if (r.failed.length) parts.push(`${r.failed.length} failed`);
      setNotice(parts.join(" · "));
    } finally { unlisten(); }
    await reload();
  });

  const doRebuild = () => run(async () => {
    const n = await rebuildIndex();
    setNotice(`Index rebuilt: ${n} photos`);
    await reload();
  });

  // Handlers read latest state via a ref so the key listener is registered once.
  const live = useRef({ assets, selected, cols, busy, doRebuild });
  live.current = { assets, selected, cols, busy, doRebuild };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable]")) return;
      const { assets, selected, cols, busy, doRebuild } = live.current;
      if (e.metaKey && e.shiftKey && e.key.toLowerCase() === "r") {
        e.preventDefault(); if (!busy) doRebuild(); return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || !assets.length) return;
      if (e.key.toLowerCase() === "f" && selected !== null) {
        const a = assets[selected];
        toggleFavorite(a.id)
          .then((fav) => setAssets((xs) => xs.map((x) => (x.id === a.id ? { ...x, favorite: fav } : x))))
          .catch((err) => setError(String(err)));
        return;
      }
      const d = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols } as Record<string, number>)[e.key];
      if (d === undefined) return;
      e.preventDefault();
      const next = Math.min(assets.length - 1, Math.max(0, (selected ?? -d) + d));
      setSelected(next);
      virt.scrollToIndex(Math.floor(next / cols));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [virt]);

  const favCount = useMemo(() => assets.reduce((n, a) => n + (a.favorite ? 1 : 0), 0), [assets]);
  const onSelect = useCallback((i: number) => setSelected(i), []);

  return (
    <div className="library">
      <header className="bar">
        <strong>{vault.name}</strong>
        <span className="muted">{assets.length} photos · {favCount} favourites</span>
        <span className="spacer" />
        <button className="primary" disabled={busy} onClick={doImport}>Import folder…</button>
        <button disabled={busy} onClick={doRebuild}>Rebuild index</button>
        <button onClick={onClose}>Close vault</button>
        {progress && (
          <div className="progress"><div style={{ width: `${progress.total ? (100 * progress.done) / progress.total : 0}%` }} /></div>
        )}
      </header>
      {(notice || error) && (
        <div className={"note" + (error ? " error" : "")}>
          <span>{error ?? notice}</span>
          <button className="link" onClick={() => { setNotice(null); setError(null); }}>Dismiss</button>
        </div>
      )}
      <div className="scroll" ref={scrollRef}>
        {assets.length === 0 ? (
          <div className="empty muted">No photos yet. Import a folder to start.</div>
        ) : (
          <div style={{ height: virt.getTotalSize(), position: "relative" }}>
            {virt.getVirtualItems().map((row) => (
              <div
                key={row.key}
                className="row-grid"
                style={{ transform: `translateY(${row.start}px)`, height: row.size, gridTemplateColumns: `repeat(${cols}, 170px)` }}
              >
                {assets.slice(row.index * cols, (row.index + 1) * cols).map((a, j) => {
                  const i = row.index * cols + j;
                  return <Tile key={a.id} a={a} index={i} selected={i === selected} onSelect={onSelect} />;
                })}
              </div>
            ))}
          </div>
        )}
      </div>
      <footer className="status">←→↑↓ move · F favourite · ⌘⇧R rebuild index</footer>
    </div>
  );
}
