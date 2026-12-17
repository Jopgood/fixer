import { useEffect, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import {
  COLLECTION_KINDS, fmtDate, fmtRange, gearName, saveCollection, saveKit, stockName, updateFrame, updateRoll,
  type Asset, type Collection, type Edit, type Kit, type RollItem, type Suggestion,
} from "./api";
import Icon from "./Icon";

type Props = {
  roll: RollItem | null;
  frame: Asset | null;
  kit: Kit;
  onKit: (k: Kit) => void;
  onChanged: () => Promise<void>;
  onError: (e: string) => void;
  onEdit: (e: Edit) => void;
  /** Every tag in the library, for the tag field's suggestions. */
  allTags: string[];
  collections: Collection[];
  /** The collection being viewed. */
  collection: Collection | null;
  /** Two or more photos picked together; edits go to all of them. */
  picked: Asset[];
  /** Accept or reject waiting AI suggestions on the frame (or picked frames). */
  onReview: (accept: boolean, pick?: Suggestion) => void;
};

/** Right panel: the selected frame, else the roll being viewed. */
export default function Panel(p: Props) {
  if (p.picked.length > 1) return <ManyPanel {...p} />;
  if (p.frame && p.frame.rollId) return <FramePanel {...p} frame={p.frame} />;
  if (p.frame) return <DigitalPanel {...p} a={p.frame} />;
  if (p.roll) return <RollPanel {...p} roll={p.roll} />;
  if (p.collection) return <CollectionPanel {...p} c={p.collection} />;
  return <aside className="panel muted small">Select a photo or a roll.</aside>;
}

function Preview({ a }: { a: Asset }) {
  return <div className="preview">{a.thumb && <img src={convertFileSrc(a.thumb)} alt="" draggable={false} />}</div>;
}

/** A text field that saves on blur or Enter, and only if it changed. */
function Field(p: {
  label: string; value: string; onSave: (v: string) => void; placeholder?: string; list?: string;
  mono?: boolean; hint?: React.ReactNode; multiline?: boolean; id?: string;
}) {
  const [v, setV] = useState(p.value);
  useEffect(() => setV(p.value), [p.value]);
  const save = () => { if (v.trim() !== p.value) p.onSave(v.trim()); };
  const common = {
    id: p.id, value: v, placeholder: p.placeholder, className: p.mono ? "mono" : undefined,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV(e.target.value),
    onBlur: save,
  };
  return (
    <label className="field">
      <span className="flabel">{p.label}{p.hint && <span className="hint">{p.hint}</span>}</span>
      {p.multiline
        ? <textarea rows={3} {...common} />
        : <input list={p.list} {...common} onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            if (e.key === "Escape") { setV(p.value); setTimeout(() => (e.target as HTMLInputElement).blur()); }
          }} />}
    </label>
  );
}

/** Name, stars and tags: the same for film and digital. */
/** Several photos at once: shows what they share; edits apply to all. */
function ManyPanel(p: Props) {
  const xs = p.picked;
  const shared = (f: (a: Asset) => string[]) => f(xs[0]).filter((v) => xs.every((a) => f(a).includes(v)));
  const a: Asset = {
    ...xs[0],
    rating: xs.every((x) => x.rating === xs[0].rating) ? xs[0].rating : 0,
    tags: shared((x) => x.tags),
    collections: shared((x) => x.collections),
  };
  return (
    <aside className="panel">
      <div className="phead"><strong>{xs.length.toLocaleString()} photos</strong></div>
      <Meta {...p} a={a} many />
      <p className="muted small">Changes here apply to every selected photo. Esc clears the selection.</p>
    </aside>
  );
}

/** AI suggestions waiting for a person. Click a chip to accept it, ⌥-click to reject;
 * A / ⇧A accept or reject all. */
function Suggestions({ a, onReview }: { a: Asset; onReview: Props["onReview"] }) {
  if (!a.suggestions.length) return null;
  const list = [...a.suggestions].sort((x, y) => y.confidence - x.confidence);
  const caption = list.find((s) => s.kind === "caption");
  const chips = list.filter((s) => s.kind !== "caption");
  const click = (s: Suggestion) => (e: React.MouseEvent) => onReview(!e.altKey, s);
  return (
    <section className="suggest">
      <div className="row between"><span className="moss"><Icon n="sparkle" size={12} /></span>
        <span className="grow small muted">{list.length} {list.length === 1 ? "suggestion" : "suggestions"} · {ago(list[0].created)}</span>
        <button className="link small" title="Accept all (A)" onClick={() => onReview(true)}>Accept all</button>
        <button className="link small" title="Reject all (⇧A)" onClick={() => onReview(false)}>Reject</button></div>
      {caption && <button className="cap small" title="Click to accept, ⌥-click to reject" onClick={click(caption)}><Typed text={caption.value} fresh={Date.now() - Date.parse(caption.created) < 5000} /></button>}
      <span className="tags">
        {chips.map((s) => (
          <button key={s.kind + s.value} className="tag ai" title="Click to accept, ⌥-click to reject" onClick={click(s)}>
            {s.kind === "place" ? `${s.value}?` : s.value.split("|").pop()}
          </button>
        ))}
      </span>
    </section>
  );
}

/** Types a just-arrived caption out; shows it whole otherwise, or under Reduce Motion. */
function Typed({ text, fresh }: { text: string; fresh: boolean }) {
  const still = !fresh || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [n, setN] = useState(still ? text.length : 0);
  useEffect(() => {
    if (still) { setN(text.length); return; }
    setN(0);
    const t = setInterval(() => setN((i) => (i >= text.length ? (clearInterval(t), i) : i + 1)), 18);
    return () => clearInterval(t);
  }, [text, still]);
  return <>{text.slice(0, n)}</>;
}

const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return !(m >= 1) ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : fmtDate(iso.slice(0, 10));
};

function Meta({ a, onEdit, allTags, collections, many, onReview }: Props & { a: Asset; many?: boolean }) {
  const [tag, setTag] = useState("");
  return (
    <>
      {!many && <Suggestions a={a} onReview={onReview} />}
      {!many && <Field label="Name" value={a.title ?? ""} placeholder={a.originalFilename} id="title-input"
        onSave={(value) => onEdit({ kind: "title", value })} />}
      {!many && <Field label="Caption" value={a.caption ?? ""} placeholder="What's in the frame" multiline
        onSave={(value) => onEdit({ kind: "caption", value })} />}
      <div className="field">
        <span className="flabel">Rating</span>
        <span className="stars" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} className={"star" + (n <= a.rating ? " on" : "")} aria-label={`${n} stars`} title={`${n} (key ${n})`}
              onClick={() => onEdit({ kind: "rating", value: n === a.rating ? 0 : n })}>★</button>
          ))}
        </span>
      </div>
      <div className="field">
        <span className="flabel">Tags</span>
        <span className="tags">
          {a.tags.map((t) => (
            <span key={t} className="tag" title={t}>{t.split("|").pop()}
              <button className="link clear" aria-label={`Remove ${t}`} onClick={() => onEdit({ kind: "removeTags", value: [t] })}>×</button>
            </span>
          ))}
          <datalist id="all-tags">{allTags.map((t) => <option key={t} value={t} />)}</datalist>
          <input id="tag-input" className="tag add" list="all-tags" placeholder="+ Tag" value={tag}
            onChange={(e) => setTag(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && tag.trim()) { onEdit({ kind: "addTags", value: [tag] }); setTag(""); }
              if (e.key === "Escape") { setTag(""); (e.target as HTMLInputElement).blur(); }
            }} />
        </span>
      </div>
      {a.collections.length > 0 && (
        <div className="field">
          <span className="flabel">Collections</span>
          <span className="tags">
            {a.collections.map((id) => (
              <span key={id} className="tag">{collections.find((c) => c.id === id)?.name ?? "Unknown"}
                <button className="link clear" aria-label="Remove from collection" onClick={() => onEdit({ kind: "removeFromCollection", value: id })}>×</button>
              </span>
            ))}
          </span>
        </div>
      )}
    </>
  );
}

function KitLists({ kit }: { kit: Kit }) {
  return (
    <>
      <datalist id="kit-stocks">{kit.stocks.map((s, i) => <option key={i} value={stockName(s)} />)}</datalist>
      <datalist id="kit-cameras">{kit.cameras.map((g, i) => <option key={i} value={gearName(g)} />)}</datalist>
      <datalist id="kit-lenses">{kit.lenses.map((g, i) => <option key={i} value={gearName(g)} />)}</datalist>
      <datalist id="formats">{["35mm", "Half frame", "120", "220", "4×5", "Instant"].map((f) => <option key={f} value={f} />)}</datalist>
    </>
  );
}

/** Anything typed into a picker that isn't in the kit yet is added to it. */
function remember(kit: Kit, field: "stock" | "camera" | "lens", value: string): Kit | null {
  if (!value) return null;
  if (field === "stock") {
    return kit.stocks.some((s) => stockName(s) === value) ? null
      : { ...kit, stocks: [...kit.stocks, { maker: "", name: value, kind: "", iso: 0 }] };
  }
  const key = field === "camera" ? "cameras" : "lenses";
  return kit[key].some((g) => gearName(g) === value) ? null
    : { ...kit, [key]: [...kit[key], { maker: "", model: value, nickname: "" }] };
}

function RollPanel(p: Props & { roll: RollItem }) {
  const { roll, kit } = p;
  const save = (patch: Partial<RollItem>) =>
    updateRoll({ ...roll, ...patch }).then(p.onChanged).catch((e) => p.onError(String(e)));
  const pick = (field: "stock" | "camera" | "lens") => (v: string) => {
    const patch: Partial<RollItem> = { [field]: v };
    const stock = field === "stock" && kit.stocks.find((s) => stockName(s) === v);
    if (stock && stock.iso && roll.iso == null) patch.iso = stock.iso; // box speed unless already rated
    save(patch);
    const k = remember(kit, field, v);
    if (k) saveKit(k).then(() => p.onKit(k)).catch((e) => p.onError(String(e)));
  };
  const date = "2026, 2026-08 or 2026-08-14";
  return (
    <aside className="panel">
      <KitLists kit={kit} />
      <div className="phead">
        <strong>Roll</strong>
        <span className="small muted">{roll.count} frames</span>
      </div>
      <Field label="Name" value={roll.name} mono onSave={(name) => save({ name: name || roll.name })} />
      <Field label="Film stock" value={roll.stock} list="kit-stocks" placeholder="Kodak Portra 400" onSave={pick("stock")} />
      <div className="pair">
        <Field label="Format" value={roll.format} list="formats" placeholder="35mm" onSave={(format) => save({ format })} />
        <Field label="Rated ISO" value={roll.iso?.toString() ?? ""} mono placeholder="400"
          onSave={(v) => save({ iso: v ? Math.max(1, parseInt(v) || 0) || null : null })} />
      </div>
      <label className="field">
        <span className="flabel">Push / pull</span>
        <select value={roll.push} onChange={(e) => save({ push: +e.target.value })}>
          {[-2, -1, 0, 1, 2, 3].map((n) => <option key={n} value={n}>{n === 0 ? "Box speed" : `${n > 0 ? "Push +" : "Pull "}${n}`}</option>)}
        </select>
      </label>
      <Field label="Camera" value={roll.camera} list="kit-cameras" onSave={pick("camera")} />
      <Field label="Lens" value={roll.lens} list="kit-lenses" onSave={pick("lens")} />
      <div className="pair">
        <Field label="Shot from" value={roll.shotFrom} mono placeholder={date} onSave={(shotFrom) => save({ shotFrom })} />
        <Field label="to" value={roll.shotTo} mono placeholder="optional" onSave={(shotTo) => save({ shotTo })} />
      </div>
      <Field label="Lab" value={roll.lab} onSave={(lab) => save({ lab })} />
      <div className="pair">
        <Field label="Developed" value={roll.developed} mono placeholder={date} onSave={(developed) => save({ developed })} />
        <Field label="Scanned" value={roll.scanned} mono placeholder={date} onSave={(scanned) => save({ scanned })} />
      </div>
      <Field label="Notes" value={roll.notes} multiline onSave={(notes) => save({ notes })} />
    </aside>
  );
}

function CollectionPanel(p: Props & { c: Collection }) {
  const { c } = p;
  const save = (patch: Partial<Collection>) =>
    saveCollection({ ...c, ...patch }).then(p.onChanged).catch((e) => p.onError(String(e)));
  const date = "2026, 2026-08 or 2026-08-14";
  return (
    <aside className="panel">
      <div className="phead"><strong>Collection</strong></div>
      <Field label="Name" value={c.name} id="collection-name" onSave={(name) => save({ name: name || c.name })} />
      <label className="field">
        <span className="flabel">Kind</span>
        <select value={c.kind} onChange={(e) => save({ kind: e.target.value })}>
          {COLLECTION_KINDS.map((k) => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>)}
        </select>
      </label>
      <div className="pair">
        <Field label="From" value={c.from} mono placeholder={date} onSave={(from) => save({ from })} />
        <Field label="to" value={c.to} mono placeholder="optional" onSave={(to) => save({ to })} />
      </div>
      <Field label="Place" value={c.place} onSave={(place) => save({ place })} />
      <p className="muted small">Select photos anywhere and press C to add them.</p>
    </aside>
  );
}

function FramePanel(p: Props & { frame: Asset }) {
  const { frame: a, roll } = p;
  const save = (shotDate: string | null, camera: string | null, lens: string | null) =>
    updateFrame(a.id, shotDate ?? "", camera ?? "", lens ?? "").then(p.onChanged).catch((e) => p.onError(String(e)));
  const cur = [a.setShotDate, a.setCamera, a.setLens] as const;
  const hint = (own: string | null, clear: () => void) =>
    own ? <>this frame <button className="link clear" title="Use the roll's value" onClick={clear}>×</button></> : "from roll";
  return (
    <aside className="panel">
      <KitLists kit={p.kit} />
      <Preview a={a} />
      <div className="phead">
        <strong>Frame {a.frameNo ?? "?"}{roll ? <span className="muted"> of {roll.count}</span> : ""}</strong>
        <span className="mono small muted">{a.originalFilename}</span>
      </div>
      <Meta {...p} a={a} />
      <Field label="Shot" value={a.setShotDate ?? ""} mono
        placeholder={roll?.shotFrom ? fmtRange(roll.shotFrom, roll.shotTo) : "2026-08-14 or 2026-08-14T10:30"}
        hint={hint(a.setShotDate, () => save(null, cur[1], cur[2]))}
        onSave={(v) => save(v, cur[1], cur[2])} />
      <Field label="Camera" value={a.setCamera ?? ""} list="kit-cameras" placeholder={roll?.camera}
        hint={hint(a.setCamera, () => save(cur[0], null, cur[2]))}
        onSave={(v) => save(cur[0], v, cur[2])} />
      <Field label="Lens" value={a.setLens ?? ""} list="kit-lenses" placeholder={roll?.lens}
        hint={hint(a.setLens, () => save(cur[0], cur[1], null))}
        onSave={(v) => save(cur[0], cur[1], v)} />
      <dl className="facts">
        <dt>Film stock</dt><dd>{roll?.stock || "—"} <span className="hint">from roll</span></dd>
        <dt>Format</dt><dd>{roll?.format || "—"} <span className="hint">from roll</span></dd>
        <dt>Roll</dt><dd className="mono">{roll?.name}</dd>
      </dl>
    </aside>
  );
}

function DigitalPanel(p: Props & { a: Asset }) {
  const { a } = p;
  return (
    <aside className="panel">
      <Preview a={a} />
      <div className="phead">
        <strong className="mono small">{a.originalFilename}</strong>
        <span className="small muted">{a.width && `${a.width} × ${a.height}`}</span>
      </div>
      <Meta {...p} />
      <dl className="facts">
        <dt>Shot</dt><dd>{a.capturedAt ? `${fmtDate(a.capturedAt)} ${a.capturedAt.slice(11, 16)}` : "Unknown"} <span className="hint">EXIF</span></dd>
        <dt>Camera</dt><dd>{a.camera || "—"}</dd>
        <dt>Lens</dt><dd>{a.lens || "—"}</dd>
      </dl>
    </aside>
  );
}
