import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  fmtRange, getKit, importFolder, listAssets, listRolls, markFolderAsRoll, rebuildIndex, toggleFavorite,
  type Asset, type Kit, type RollItem, type Vault,
} from "./api";
import Panel from "./Panel";
import KitScreen from "./Kit";

type View = "all" | "favourites" | "digital" | "kit" | { roll: string };

const CELL = 180; // column width incl. gap
const GAP = 6;
const LABEL = 20;

const Heart = () => (
  <svg className="heart" viewBox="0 0 16 16" width="14" height="14" aria-label="Favourite">
    <path fill="currentColor" d="M8 14.5S1.5 10.4 1.5 6A3.5 3.5 0 0 1 8 4.3 3.5 3.5 0 0 1 14.5 6C14.5 10.4 8 14.5 8 14.5Z" />
  </svg>
);

const Tile = memo(function Tile(p: { a: Asset; index: number; selected: boolean; frames: boolean; onSelect: (i: number) => void }) {
  const { a } = p;
  return (
    <div className="tile" onClick={() => p.onSelect(p.index)}>
      <div className={"thumb" + (p.selected ? " selected" : "")}>
        {a.thumb && <img src={convertFileSrc(a.thumb)} alt="" loading="lazy" decoding="async" draggable={false} />}
        {a.favorite && <Heart />}
      </div>
      <div className="name mono" title={a.originalFilename}>
        {p.frames ? <><b>{a.frameNo ?? "–"}</b> {a.originalFilename}</> : a.originalFilename}
      </div>
    </div>
  );
});

export default function Library({ vault, onClose }: { vault: Vault; onClose: () => void }) {
  const [all, setAll] = useState<Asset[]>([]);
  const [rolls, setRolls] = useState<RollItem[]>([]);
  const [kit, setKit] = useState<Kit>({ stocks: [], cameras: [], lenses: [] });
  const [view, setView] = useState<View>("all");
  const [scans, setScans] = useState<string | null>(null); // last import's folder, offered as film scans
  const [selected, setSelected] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [width, setWidth] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  const reload = useCallback(
    () => Promise.all([listAssets().then(setAll), listRolls().then(setRolls)]).then(() => {}).catch((e) => setError(String(e))),
    [],
  );
  useEffect(() => { reload(); getKit().then(setKit).catch((e) => setError(String(e))); }, [reload]);

  const rollId = typeof view === "object" ? view.roll : null;
  const roll = rolls.find((r) => r.id === rollId) ?? null;
  const assets = useMemo(() => {
    if (rollId) return all.filter((a) => a.rollId === rollId).sort((a, b) => (a.frameNo ?? 0) - (b.frameNo ?? 0));
    if (view === "favourites") return all.filter((a) => a.favorite);
    if (view === "digital") return all.filter((a) => !a.rollId);
    return all;
  }, [all, view, rollId]);
  const go = (v: View) => { setView(v); setSelected(null); scrollRef.current?.scrollTo(0, 0); };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [view === "kit"]); // the grid is remounted when coming back from the kit screen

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
      const parts = [`Imported ${r.imported}`, ...(r.rolls ? [`${r.rolls} new ${r.rolls > 1 ? "rolls" : "roll"}`] : []), `${r.duplicates} duplicates skipped`, `${r.videos} videos skipped`, `${r.other} other files skipped`];
      if (r.failed.length) parts.push(`${r.failed.length} failed`);
      setNotice(parts.join(" · "));
      setScans(r.folder && !r.rolls ? r.folder : null);
    } finally { unlisten(); }
    await reload();
  });

  const doScans = () => run(async () => {
    const n = await markFolderAsRoll(scans!);
    setScans(null);
    setNotice(`Made ${n} ${n === 1 ? "roll" : "rolls"}. Fill in the film stock to finish ${n === 1 ? "it" : "them"}.`);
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
          .then((fav) => setAll((xs) => xs.map((x) => (x.id === a.id ? { ...x, favorite: fav } : x))))
          .catch((err) => setError(String(err)));
        return;
      }
      if (e.key === "Escape") { setSelected(null); return; }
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

  const favCount = useMemo(() => all.reduce((n, a) => n + (a.favorite ? 1 : 0), 0), [all]);
  const digitalCount = useMemo(() => all.reduce((n, a) => n + (a.rollId ? 0 : 1), 0), [all]);
  const nav = (v: View, label: React.ReactNode, count?: number) => (
    <button className={"nav" + (JSON.stringify(view) === JSON.stringify(v) ? " on" : "")} onClick={() => go(v)}>
      {label}{count !== undefined && <span className="count">{count}</span>}
    </button>
  );
  const sel = selected !== null ? assets[selected] ?? null : null;
  const frameRoll = sel?.rollId ? rolls.find((r) => r.id === sel.rollId) ?? null : roll;
  const onSelect = useCallback((i: number) => setSelected(i), []);

  return (
    <div className="library">
      <header className="bar">
        <strong>{vault.name}</strong>
        <span className="muted">{all.length} photos · {favCount} favourites</span>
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
          <span className="spacer" />
          {scans && !error && <button disabled={busy} onClick={doScans} title="Make each folder of this import a roll">These are film scans</button>}
          <button className="link" onClick={() => { setNotice(null); setError(null); setScans(null); }}>Dismiss</button>
        </div>
      )}
      <div className="body">
      <nav className="side">
        {nav("all", "All photos", all.length)}
        {nav("favourites", "Favourites", favCount)}
        {nav("digital", "Digital", digitalCount)}
        <h3>Rolls</h3>
        {rolls.length === 0 && <p className="muted small pad">Lab folders you import show up here.</p>}
        {rolls.map((r) => nav({ roll: r.id }, (
          <><span className={"dot" + (r.stock ? "" : " draft")} title={r.stock ? r.stock : "Draft: no film stock yet"} />
            <span className="mono">{r.name}</span></>
        ), r.count))}
        <span className="spacer" />
        {nav("kit", "Kit")}
      </nav>
      {view === "kit" ? <KitScreen kit={kit} onKit={setKit} onError={setError} /> : <>
      <main className="main">
      {roll && (
        <div className="chips">
          <span className="chip mono">Roll {roll.name}</span>
          <span className="chip">{roll.stock || <span className="muted">No film stock</span>}</span>
          {roll.format && <span className="chip">{roll.format}</span>}
          {roll.shotFrom && <span className="chip">{fmtRange(roll.shotFrom, roll.shotTo)}</span>}
          {roll.camera && <span className="chip">{roll.camera}</span>}
        </div>
      )}
      <div className="scroll" ref={scrollRef}>
        {assets.length === 0 ? (
          <div className="empty muted">{all.length ? "Nothing here." : "No photos yet. Import a folder to start."}</div>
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
                  return <Tile key={a.id} a={a} index={i} selected={i === selected} frames={!!rollId} onSelect={onSelect} />;
                })}
              </div>
            ))}
          </div>
        )}
      </div>
      </main>
      <Panel roll={frameRoll} frame={sel} kit={kit} onKit={setKit} onChanged={reload} onError={setError} />
      </>}
      </div>
      <footer className="status">←→↑↓ move · F favourite · Esc roll details · ⌘⇧R rebuild index</footer>
    </div>
  );
}
