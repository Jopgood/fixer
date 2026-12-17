import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  applyEdit, applyReview, reviewSuggestions, editAssets, fmtRange, getKit, importFolder, listAssets, listCollections, listRolls, markFolderAsRoll,
  rebuildIndex, saveCollection, suggestEstimate, suggest, cancelSuggest, type Estimate, type SuggestProgress, type Asset, type Collection, type Edit, type Kit, type RollItem, type Vault,
} from "./api";
import Icon, { type IconName } from "./Icon";
import Panel from "./Panel";
import KitScreen from "./Kit";
import AiScreen from "./Ai";
import Loupe from "./Loupe";
import Present from "./Present";
import FilterBar, { applyFilter, NO_FILTER, type Filter } from "./Filters";
import Commands, { type Command } from "./Commands";

type View = "all" | "favourites" | "digital" | "kit" | "ai" | "suggestions" | { roll: string } | { collection: string };
type Tab = "all" | "favourites" | "untagged";

const MIN = 150; // smallest tile width
const GAP = 12;
const LABEL = 19; // label row under a tile, incl. its gap
const PAD = 20; // grid side padding

const Tile = memo(function Tile(p: { a: Asset; index: number; selected: boolean; frames: boolean; arriving: boolean; onSelect: (i: number, e: React.MouseEvent) => void; onOpen: (i: number) => void }) {
  const { a } = p;
  return (
    <div className="tile" onClick={(e) => p.onSelect(p.index, e)} onDoubleClick={() => p.onOpen(p.index)}>
      <div className={"thumb" + (p.selected ? " selected" : "") + (p.arriving ? " arrive" : "")}>
        {a.thumb && <img src={convertFileSrc(a.thumb)} alt="" loading="lazy" decoding="async" draggable={false} />}
      </div>
      <div className="label mono" title={a.title ? `${a.title} (${a.originalFilename})` : a.originalFilename}>
        <span className="name">{p.frames ? String(a.frameNo ?? "–").padStart(2, "0") : a.title || a.originalFilename}</span>
        {a.rating > 0 && <span className="moss">{"★".repeat(a.rating)}</span>}
        {a.favorite && <span className="moss" aria-label="Favourite"><Icon n="heart" size={11} /></span>}
      </div>
    </div>
  );
});

export default function Library({ vault, onClose }: { vault: Vault; onClose: () => void }) {
  const [all, setAll] = useState<Asset[]>([]);
  const [rolls, setRolls] = useState<RollItem[]>([]);
  const [filter, setFilter] = useState<Filter | null>(null); // null: bar hidden
  const [collections, setCollections] = useState<Collection[]>([]);
  const [kit, setKit] = useState<Kit>({ stocks: [], cameras: [], lenses: [] });
  const [view, setView] = useState<View>("all");
  const [tab, setTab] = useState<Tab>("all");
  const [scans, setScans] = useState<string | null>(null); // last import's folder, offered as a roll
  const [selected, setSelected] = useState<number | null>(null);
  // Extra photos picked with Shift- or Cmd-click or ⌘A; `selected` stays the one in focus.
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loupe, setLoupe] = useState(false);
  const [present, setPresent] = useState<{ list: Asset[]; start: number } | null>(null);
  const [cmdk, setCmdk] = useState<string | null>(null); // open, with this starting query
  const [ask, setAsk] = useState<{ ids: number[]; again: boolean; est: Estimate } | null>(null); // confirm before sending
  const [suggesting, setSuggesting] = useState(false);
  const [arriving, setArriving] = useState<Set<number>>(new Set()); // answers that just came back, for the sweep
  const [group, setGroup] = useState<string | null>(null); // the queue's open tag group ("tag:dusk")
  const [width, setWidth] = useState(0);
  const [headH, setHeadH] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLElement>(null);

  const reload = useCallback(
    () => Promise.all([listAssets().then(setAll), listRolls().then(setRolls), listCollections().then(setCollections)]).then(() => {}).catch((e) => setError(String(e))),
    [],
  );
  useEffect(() => { reload(); getKit().then(setKit).catch((e) => setError(String(e))); }, [reload]);

  const rollId = typeof view === "object" && "roll" in view ? view.roll : null;
  const collectionId = typeof view === "object" && "collection" in view ? view.collection : null;
  const collection = collections.find((c) => c.id === collectionId) ?? null;
  const roll = rolls.find((r) => r.id === rollId) ?? null;
  const inView = useMemo(() => {
    if (rollId) return all.filter((a) => a.rollId === rollId).sort((a, b) => (a.frameNo ?? 0) - (b.frameNo ?? 0));
    if (collectionId) return all.filter((a) => a.collections.includes(collectionId));
    if (view === "favourites") return all.filter((a) => a.favorite);
    if (view === "digital") return all.filter((a) => !a.rollId);
    if (view === "suggestions") {
      const waiting = all.filter((a) => a.suggestions.length && (!group || a.suggestions.some((x) => `${x.kind}:${x.value}` === group)));
      return waiting.sort((a, b) => (a.rollId ?? "").localeCompare(b.rollId ?? "") || (a.frameNo ?? 0) - (b.frameNo ?? 0));
    }
    return all;
  }, [all, view, rollId, collectionId, group]);
  // The queue's groups: each suggested tag or place, with the frames waiting on it.
  const groups = useMemo(() => {
    if (view !== "suggestions") return [];
    const m = new Map<string, { kind: string; value: string; ids: number[] }>();
    for (const a of all) for (const x of a.suggestions) {
      if (x.kind === "caption") continue;
      const k = `${x.kind}:${x.value}`;
      if (!m.has(k)) m.set(k, { kind: x.kind, value: x.value, ids: [] });
      m.get(k)!.ids.push(a.id);
    }
    return [...m.entries()].sort((a, b) => b[1].ids.length - a[1].ids.length || a[0].localeCompare(b[0]));
  }, [all, view]);
  const waitingCount = useMemo(() => all.reduce((n, a) => n + (a.suggestions.length ? 1 : 0), 0), [all]);
  const rollMap = useMemo(() => new Map(rolls.map((r) => [r.id, r])), [rolls]);
  const shown = useMemo(() => (filter ? applyFilter(inView, filter, rollMap) : inView), [inView, filter, rollMap]);
  const assets = useMemo(() => (tab === "favourites" ? shown.filter((a) => a.favorite) : tab === "untagged" ? shown.filter((a) => !a.tags.length) : shown), [shown, tab]);
  const go = (v: View) => { setGroup(null); setFilter(null); setView(v); setTab("all"); setSelected(null); setPicked(new Set()); setLoupe(false); scrollRef.current?.scrollTo(0, 0); };
  const pickTab = (t: Tab) => { setTab(t); setSelected(null); setPicked(new Set()); scrollRef.current?.scrollTo(0, 0); };

  useEffect(() => {
    const el = scrollRef.current, head = headRef.current;
    if (!el || !head) return;
    const ro = new ResizeObserver(() => { setWidth(el.clientWidth - 2 * PAD); setHeadH(head.offsetHeight); });
    ro.observe(el); ro.observe(head);
    return () => ro.disconnect();
  }, [view === "kit" || view === "ai"]); // the grid is remounted when coming back from a settings screen

  // Tiles stretch to fill the width; 3:2, the shape of a 35mm frame.
  const cols = Math.max(1, Math.floor((width + GAP) / (MIN + GAP)));
  const tileW = Math.max(MIN, (width - (cols - 1) * GAP) / cols);
  const rowH = Math.round((tileW * 2) / 3 + LABEL + GAP);
  const virt = useVirtualizer({
    count: Math.ceil(assets.length / cols),
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowH,
    scrollMargin: headH,
    overscan: 4,
  });
  useEffect(() => virt.measure(), [rowH, virt]);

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
      setScans(r.folder);
    } finally { unlisten(); }
    await reload();
  });

  const doScans = () => run(async () => {
    const n = await markFolderAsRoll(scans!);
    setScans(null);
    setNotice(`Made ${n} ${n === 1 ? "roll" : "rolls"}. Fill in the film stock to finish ${n === 1 ? "it" : "them"}.`);
    await reload();
  });

  // AI: nothing is sent until the user has seen the count and cost and said yes.
  const askSuggest = (ids: number[], again = false) =>
    suggestEstimate(ids, again).then((est) => setAsk({ ids, again, est })).catch((e) => setError(String(e)));
  const doSuggest = (ids: number[], again: boolean) => {
    setAsk(null); setSuggesting(true); setError(null); setNotice(null);
    let unlisten = () => {};
    listen<SuggestProgress>("suggest-progress", (e) => {
      const p = e.payload;
      setProgress({ done: p.done, total: p.total });
      if (p.error) return;
      setAll((xs) => xs.map((x) => (x.id === p.id ? { ...x, suggestions: p.suggestions } : x)));
      setArriving((s) => new Set(s).add(p.id));
      setTimeout(() => setArriving((s) => { const n = new Set(s); n.delete(p.id); return n; }), 1200);
    }).then((u) => (unlisten = u));
    suggest(ids, again)
      .then((r) => {
        const parts = [`Suggestions ready for ${r.done} ${r.done === 1 ? "frame" : "frames"}`];
        if (r.failed) parts.push(`${r.failed} failed: ${r.error}`);
        if (r.cancelled) parts.push("stopped");
        (r.failed && !r.done ? setError : setNotice)(parts.join(" · "));
      })
      .catch((e) => setError(String(e)))
      .finally(() => { unlisten(); setSuggesting(false); setProgress(null); });
  };

  const doRebuild = () => run(async () => {
    const n = await rebuildIndex();
    setNotice(`Index rebuilt: ${n} photos`);
    await reload();
  });

  // Sidecars first; the grid updates when they're written.
  const edit = (ids: number[], e: Edit) =>
    editAssets(ids, e)
      .then(() => setAll((xs) => xs.map((x) => (ids.includes(x.id) ? applyEdit(x, e) : x))))
      .catch((err) => setError(String(err)));
  const sel = selected !== null ? assets[selected] ?? null : null;
  // What an edit applies to: every picked photo, or else the one in focus.
  const targets = picked.size > 1 ? assets.filter((a) => picked.has(a.id)) : sel ? [sel] : [];
  const ids = targets.map((a) => a.id);
  const review = (accept: boolean, pick?: { kind: string; value: string }, among = targets) => {
    const on = among.filter((a) => a.suggestions.length).map((a) => a.id);
    if (!on.length) return;
    const p = pick && { kind: pick.kind, value: pick.value };
    reviewSuggestions(on, accept, p)
      .then(() => setAll((xs) => xs.map((x) => (on.includes(x.id) ? applyReview(x, accept, p) : x))))
      .catch((err) => setError(String(err)));
  };
  const toggleFav = () => edit(ids, { kind: "favorite", value: !targets.every((a) => a.favorite) });
  const focus = (id: string) => setTimeout(() => document.getElementById(id)?.focus());

  // Handlers read latest state via a ref so the key listener is registered once.
  // Present shows what's on screen: its favourites, or all of it if none are favourites.
  const startPresent = () => {
    const favs = assets.filter((a) => a.favorite);
    const list = favs.length ? favs : assets;
    if (!list.length) return;
    const at = sel ? list.findIndex((a) => a.id === sel.id) : -1;
    setPresent({ list, start: Math.max(0, at) });
  };
  const live = useRef({ assets, selected, cols, busy, doRebuild, toggleFav, edit, loupe, ids, review, toggleFilter: () => {}, startPresent: () => {} });
  live.current = { assets, selected, cols, busy, doRebuild, toggleFav, edit, loupe, ids, review, toggleFilter: () => setFilter((f) => (f ? null : NO_FILTER)), startPresent };

  useEffect(() => {
    const un = listen("select-all", () => {
      const t = document.activeElement;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) { t.select(); return; }
      const { assets } = live.current;
      if (assets.length) { setPicked(new Set(assets.map((a) => a.id))); setSelected((s) => s ?? 0); }
    });
    return () => { un.then((f) => f()); };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable]")) return;
      const { assets, selected, busy, doRebuild, loupe, ids } = live.current;
      const cols = loupe ? 1 : live.current.cols; // in the loupe, up and down move like left and right
      if (e.metaKey && e.key.toLowerCase() === "k") { e.preventDefault(); setCmdk(""); return; }
      if (e.metaKey && e.key.toLowerCase() === "p") { e.preventDefault(); live.current.startPresent(); return; }
      if (e.metaKey && e.shiftKey && e.key.toLowerCase() === "r") {
        e.preventDefault(); if (!busy) doRebuild(); return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || !assets.length) return;
      if (e.key === "F") { live.current.toggleFilter(); return; }
      if (e.key.toLowerCase() === "a" && selected !== null) { live.current.review(!e.shiftKey); return; }
      if (e.key === "f" && selected !== null) {
        live.current.toggleFav();
        return;
      }
      if (/^[0-5]$/.test(e.key) && selected !== null) {
        live.current.edit(ids, { kind: "rating", value: +e.key });
        return;
      }
      if (selected !== null && e.key === "c") { e.preventDefault(); setCmdk("add to "); return; }
      if (selected !== null && (e.key === "r" || e.key === "t")) {
        e.preventDefault(); focus(e.key === "r" ? "title-input" : "tag-input"); return;
      }
      if (e.key === "Enter" && selected !== null) { e.preventDefault(); setLoupe(true); return; }
      if (e.key === "Escape") { if (loupe) setLoupe(false); else { setSelected(null); setPicked(new Set()); } return; }
      const d = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols } as Record<string, number>)[e.key];
      if (d === undefined) return;
      e.preventDefault();
      const next = Math.min(assets.length - 1, Math.max(0, (selected ?? -d) + d));
      setSelected(next);
      setPicked(new Set());
      virt.scrollToIndex(Math.floor(next / live.current.cols));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [virt]);

  const favCount = useMemo(() => all.reduce((n, a) => n + (a.favorite ? 1 : 0), 0), [all]);
  const digitalCount = useMemo(() => all.reduce((n, a) => n + (a.rollId ? 0 : 1), 0), [all]);
  const viewUntagged = useMemo(() => shown.reduce((n, a) => n + (a.tags.length ? 0 : 1), 0), [shown]);
  const toggleFilter = () => setFilter((f) => (f ? null : NO_FILTER));
  const viewFavs = useMemo(() => shown.reduce((n, a) => n + (a.favorite ? 1 : 0), 0), [shown]);
  const collCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of all) for (const c of a.collections) m.set(c, (m.get(c) ?? 0) + 1);
    return m;
  }, [all]);
  const newCollection = (ids: number[]) =>
    saveCollection({ id: "", name: "New collection", kind: "shoot", from: "", to: "", place: "" })
      .then(async (c) => {
        if (ids.length) await editAssets(ids, { kind: "addToCollection", value: c.id });
        await reload();
        go({ collection: c.id }); // so it can be named straight away
        setTimeout(() => (document.getElementById("collection-name") as HTMLInputElement | null)?.select(), 50);
      })
      .catch((e) => setError(String(e)));
  const allTags = useMemo(() => [...new Set(all.flatMap((a) => a.tags))].sort(), [all]);
  const isView = (v: View) => JSON.stringify(view) === JSON.stringify(v);
  const nav = (v: View, icon: React.ReactNode, label: React.ReactNode, count?: number) => (
    <button key={JSON.stringify(v)} className={"nav" + (isView(v) ? " on" : "")} onClick={() => go(v)}>
      {icon}<span className="grow">{label}</span>{count !== undefined && <span className="count">{count.toLocaleString()}</span>}
    </button>
  );
  const railBtn = (icon: IconName, label: string, onClick: () => void, on = false) => (
    <button className={"rail-btn" + (on ? " on" : "")} aria-label={label} title={label} disabled={busy && !on} onClick={onClick}>
      <Icon n={icon} size={16} />
    </button>
  );
  const frameRoll = sel?.rollId ? rolls.find((r) => r.id === sel.rollId) ?? null : roll;
  const anchor = useRef(0);
  const onSelect = useCallback((i: number, e: React.MouseEvent) => {
    const { assets, selected } = live.current;
    if (e.shiftKey) {
      const [a, b] = [Math.min(anchor.current, i), Math.max(anchor.current, i)];
      setPicked(new Set(assets.slice(a, b + 1).map((x) => x.id)));
    } else if (e.metaKey) {
      setPicked((p) => {
        const n = new Set(p.size ? p : selected !== null && assets[selected] ? [assets[selected].id] : []);
        if (n.has(assets[i].id)) n.delete(assets[i].id); else n.add(assets[i].id);
        return n;
      });
      anchor.current = i;
    } else {
      setPicked(new Set());
      anchor.current = i;
    }
    setSelected(i);
  }, []);
  const onOpen = useCallback((i: number) => { setSelected(i); setPicked(new Set()); setLoupe(true); }, []);
  const many = picked.size > 1;
  const commands: Command[] = [
    ...(sel ? [
      { label: targets.every((a) => a.favorite) ? "Remove from favourites" : "Add to favourites", keys: "F", run: toggleFav },
      ...[0, 1, 2, 3, 4, 5].map((n) => ({ label: n ? `Rate ${"★".repeat(n)}` : "Clear rating", keys: String(n), run: () => edit(ids, { kind: "rating", value: n }) })),
      ...(many ? [] : loupe ? [{ label: "Back to grid", keys: "Esc", run: () => setLoupe(false) }]
        : [{ label: "Open large", keys: "↩", run: () => setLoupe(true) }]),
      ...(many ? [] : [{ label: "Rename…", keys: "R", run: () => focus("title-input") }]),
      { label: "Add tag…", keys: "T", run: () => focus("tag-input") },
      ...(targets.some((a) => a.suggestions.length) ? [
        { label: "Accept suggestions", keys: "A", run: () => review(true) },
        { label: "Reject suggestions", keys: "⇧A", run: () => review(false) },
      ] : []),
      ...collections.filter((c) => !targets.every((a) => a.collections.includes(c.id))).map((c) => ({
        label: `Add to ${c.name}`, keys: "C", run: () => edit(ids, { kind: "addToCollection", value: c.id }),
      })),
      { label: "Add to a new collection…", run: () => newCollection(ids) },
    ] : []),
    ...(assets.length ? [{ label: "Present", keys: "⌘P", run: startPresent }] : []),
    { label: filter ? "Hide filters" : "Filter…", keys: "⇧F", run: toggleFilter },
    ...(roll ? [{ label: "Suggest tags for this roll", run: () => askSuggest(inView.map((a) => a.id)) }] : []),
    ...(ids.length ? [{ label: many ? "Suggest tags for selection" : "Suggest tags for this frame", run: () => askSuggest(ids) },
      { label: "Suggest again for " + (many ? "selection" : "this frame"), run: () => askSuggest(ids, true) }] : []),
    { label: "Import folder…", run: doImport },
    { label: "New collection", run: () => newCollection([]) },
    { label: "Go to All photos", run: () => go("all") },
    { label: "Go to Favourites", run: () => go("favourites") },
    { label: "Go to Digital", run: () => go("digital") },
    { label: "Open Suggestions", run: () => go("suggestions") },
    ...rolls.map((r) => ({ label: `Go to roll ${r.name}`, run: () => go({ roll: r.id }) })),
    ...collections.map((c) => ({ label: `Go to collection ${c.name}`, run: () => go({ collection: c.id }) })),
    { label: "Go to Kit", run: () => go("kit") },
    { label: "AI settings", run: () => go("ai") },
    { label: "Rebuild index", keys: "⌘⇧R", run: doRebuild },
    { label: "Close vault", run: onClose },
  ];
  const title = roll ? `Roll ${roll.name}` : collection ? collection.name : view === "favourites" ? "Favourites" : view === "digital" ? "Digital" : view === "suggestions" ? "Suggestions" : "All photos";

  return (
    <div className="library">
      {ask && (
        <div className="overlay" onMouseDown={() => setAsk(null)}>
          <div className="cmdk dialog" onMouseDown={(e) => e.stopPropagation()}>
            {ask.est.blocked ? <>
              <p>{ask.est.blocked}</p>
              <div className="row end"><button onClick={() => setAsk(null)}>Close</button>
                <button className="primary" onClick={() => { setAsk(null); go("ai"); }}>Open AI settings</button></div>
            </> : ask.est.frames === 0 ? <>
              <p>These frames already have suggestions.</p>
              <div className="row end"><button onClick={() => setAsk(null)}>Close</button>
                <button className="primary" onClick={() => askSuggest(ask.ids, true)}>Ask again</button></div>
            </> : <>
              <h2 className="plain">Send {ask.est.frames} {ask.est.frames === 1 ? "frame" : "frames"} to {ask.est.model}?</h2>
              <p className="muted small">A 1024-pixel copy of each, without metadata, plus the roll's film stock and collection names. About ${ask.est.dollars < 0.01 ? "0.01" : ask.est.dollars.toFixed(2)} on your API key. Suggestions wait for you to accept them.</p>
              <div className="row end"><button onClick={() => setAsk(null)}>Cancel</button>
                <button className="primary" autoFocus onClick={() => doSuggest(ask.ids, ask.again)}>Send</button></div>
            </>}
          </div>
        </div>
      )}
      {cmdk !== null && <Commands commands={commands} initial={cmdk} onClose={() => setCmdk(null)} />}
      <div className="rail" data-tauri-drag-region>
        {railBtn("library", "Library", () => go("all"), view !== "kit" && view !== "ai")}
        {railBtn("import", "Import folder…", doImport)}
        <span className="spacer" data-tauri-drag-region />
        {railBtn("rebuild", "Rebuild index (⌘⇧R)", doRebuild)}
        {railBtn("close", "Close vault", onClose)}
      </div>
      <nav className="side">
        <div className="vault" data-tauri-drag-region>
          <span className="grow" title={vault.path}>{vault.name}</span>
          <button className="link mono small" title="Command menu" onClick={() => setCmdk("")}>⌘K</button>
        </div>
        <div className="group">
          {nav("all", <Icon n="photos" />, "All photos", all.length)}
          {nav("favourites", <Icon n="heart" />, "Favourites", favCount)}
          {nav("digital", <Icon n="camera" />, "Digital", digitalCount)}
          {waitingCount > 0 && nav("suggestions", <span className="moss"><Icon n="sparkle" /></span>, "Suggestions", waitingCount)}
        </div>
        <div className="group">
          <h3>Rolls</h3>
          {rolls.length === 0 && <p className="muted small pad">Import film scans, then choose Make a roll.</p>}
          {rolls.map((r) => nav({ roll: r.id },
            <span className="ico" title={r.stock || "Draft: no film stock yet"}><Icon n={r.stock ? "roll" : "draft"} dashed={!r.stock} /></span>,
            <span className="mono small">{r.name}</span>, r.count))}
        </div>
        <div className="group">
          <h3 className="row">Collections<span className="spacer" />
            <button className="link" title="New collection" aria-label="New collection" onClick={() => newCollection([])}>+</button></h3>
          {collections.map((c) => nav({ collection: c.id }, <Icon n="folder" />, c.name, collCounts.get(c.id) ?? 0))}
        </div>
        <span className="spacer" />
        {nav("kit", <Icon n="kit" />, "Kit")}
        {nav("ai", <Icon n="settings" />, "AI settings")}
      </nav>
      <div className="frame">
        {progress && (
          <div className="progress"><div style={{ width: `${progress.total ? (100 * progress.done) / progress.total : 0}%` }} /></div>
        )}
        {view === "kit" ? <KitScreen kit={kit} onKit={setKit} onError={setError} /> : view === "ai" ? <AiScreen onError={setError} /> : <>
        <main className="main">
          <div className="topbar" data-tauri-drag-region>
            <span className="muted">{roll ? "Rolls" : collection ? "Collections" : "Library"}</span><span className="sep">›</span>
            <span className={roll ? "mono small" : ""}>{roll ? roll.name : title}</span>
            <span className="spacer" data-tauri-drag-region />
            <button className={"chip" + (filter ? " on" : "")} title="Filter (⇧F)" onClick={toggleFilter}><Icon n="filter" size={12} />Filter</button>
          </div>
          {filter && <FilterBar f={filter} onChange={(f) => { setFilter(f); setSelected(null); setPicked(new Set()); }}
            inView={inView} rolls={rollMap} collections={collections} />}
          {suggesting && !notice && !error && (
            <div className="note"><span>Asking Claude… {progress ? `${progress.done} of ${progress.total}` : ""}</span><span className="spacer" />
              <button onClick={() => cancelSuggest()}>Stop</button></div>
          )}
          {(notice || error) && (
            <div className={"note" + (error ? " error" : "")}>
              <span>{error ?? notice}</span>
              <span className="spacer" />
              {scans && !error && <button disabled={busy} onClick={doScans} title="Make each folder of this import a roll">Make a roll</button>}
              <button className="link" onClick={() => { setNotice(null); setError(null); setScans(null); }}>Dismiss</button>
            </div>
          )}
          {loupe && sel && <Loupe a={sel} />}
          {present && <Present {...present} onClose={() => setPresent(null)} />}
          <div className="scroll" ref={scrollRef} hidden={loupe && !!sel}>
            <header className="head" ref={headRef}>
              <h1>{title}</h1>
              {roll && (
                <div className="chips">
                  <span className="chip"><span className="moss"><Icon n="roll" size={12} /></span>{roll.stock || <span className="muted">No film stock</span>}</span>
                  {roll.format && <span className="chip"><Icon n="film" size={12} />{roll.format}</span>}
                  {roll.shotFrom && <span className="chip"><Icon n="calendar" size={12} />{fmtRange(roll.shotFrom, roll.shotTo)}</span>}
                  {roll.camera && <span className="chip"><Icon n="camera" size={12} />{roll.camera}</span>}
                  {roll.lens && <span className="chip"><Icon n="lens" size={12} />{roll.lens}</span>}
                </div>
              )}
              {collection && (collection.from || collection.place) && (
                <div className="chips">
                  {collection.from && <span className="chip"><Icon n="calendar" size={12} />{fmtRange(collection.from, collection.to)}</span>}
                  {collection.place && <span className="chip">{collection.place}</span>}
                  <span className="chip muted">{collection.kind}</span>
                </div>
              )}
              {view === "suggestions" && (
                <div className="groups">
                  <p className="muted small">Frames with suggestions waiting. Accept or reject a whole group here, or select a frame to go one by one (A accepts, ⇧A rejects).</p>
                  {groups.map(([k, g]) => {
                    const on = all.filter((a) => g.ids.includes(a.id));
                    return (
                      <div key={k} className={"group-row" + (group === k ? " on" : "")}>
                        <button className="link grow" onClick={() => { setGroup(group === k ? null : k); setSelected(null); setPicked(new Set()); }}>
                          {g.kind === "place" ? `${g.value}?` : g.value} <span className="muted">· {g.ids.length} {g.ids.length === 1 ? "frame" : "frames"}</span>
                        </button>
                        <button className="link small" onClick={() => review(true, g, on)}>Accept all</button>
                        <button className="link small" onClick={() => review(false, g, on)}>Reject all</button>
                      </div>
                    );
                  })}
                </div>
              )}
              {view !== "favourites" && view !== "suggestions" && (
                <div className="tabs">
                  <button className={tab === "all" ? "on" : ""} onClick={() => pickTab("all")}>All <span className="muted">{shown.length.toLocaleString()}</span></button>
                  <button className={tab === "favourites" ? "on" : ""} onClick={() => pickTab("favourites")}>Favourites <span className="muted">{viewFavs.toLocaleString()}</span></button>
                  {allTags.length > 0 && <button className={tab === "untagged" ? "on" : ""} onClick={() => pickTab("untagged")}>Untagged <span className="muted">{viewUntagged.toLocaleString()}</span></button>}
                </div>
              )}
            </header>
            {assets.length === 0 ? (
              <div className="empty muted">{collection && !inView.length ? "Empty. Select photos anywhere and press C to add them here."
                : view === "suggestions" ? "Nothing waiting. Suggest tags for a roll from ⌘K." : all.length ? "Nothing here." : "No photos yet. Import a folder to start."}</div>
            ) : (
              <div className="grid" style={{ height: virt.getTotalSize() }}>
                {virt.getVirtualItems().map((row) => (
                  <div
                    key={row.key}
                    className="row-grid"
                    style={{ transform: `translateY(${row.start - headH}px)`, height: row.size, gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
                  >
                    {assets.slice(row.index * cols, (row.index + 1) * cols).map((a, j) => {
                      const i = row.index * cols + j;
                      return <Tile key={a.id} a={a} index={i} selected={i === selected || picked.has(a.id)} frames={!!rollId} arriving={arriving.has(a.id)} onSelect={onSelect} onOpen={onOpen} />;
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>
        </main>
        <Panel roll={frameRoll} frame={sel} picked={many ? targets : []} kit={kit} onKit={setKit} onChanged={reload} onError={setError}
          onEdit={(e) => ids.length && edit(ids, e)} onReview={review} allTags={allTags} collections={collections} collection={collection} />
        </>}
      </div>
    </div>
  );
}
