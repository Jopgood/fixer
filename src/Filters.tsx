import type { Asset, Collection, RollItem } from "./api";

export type Filter = { stock: string; camera: string; collection: string; tag: string; rating: number; from: string; to: string };
export const NO_FILTER: Filter = { stock: "", camera: "", collection: "", tag: "", rating: 0, from: "", to: "" };

/** A photo's facts as the filters see them: a frame takes stock and camera from its roll. */
const facts = (a: Asset, rolls: Map<string, RollItem>) => {
  const roll = a.rollId ? rolls.get(a.rollId) : undefined;
  return { stock: roll?.stock ?? "", camera: a.setCamera || roll?.camera || a.camera || "", date: a.shotDate ?? "" };
};

export function applyFilter(xs: Asset[], f: Filter, rolls: Map<string, RollItem>): Asset[] {
  if (Object.entries(f).every(([k, v]) => v === NO_FILTER[k as keyof Filter])) return xs;
  return xs.filter((a) => {
    const x = facts(a, rolls);
    return (!f.stock || x.stock === f.stock)
      && (!f.camera || x.camera === f.camera)
      && (!f.collection || a.collections.includes(f.collection))
      // A tag also matches everything nested under it: Places matches Places|Boston.
      && (!f.tag || a.tags.some((t) => t === f.tag || t.startsWith(f.tag + "|")))
      && a.rating >= f.rating
      // Dates may be partial (2026, 2026-08), so compare the prefix each side has.
      && (!f.from || (!!x.date && x.date.slice(0, f.from.length) >= f.from))
      && (!f.to || (!!x.date && x.date.slice(0, f.to.length) <= f.to));
  });
}

export default function FilterBar({ f, onChange, inView, rolls, collections }: {
  f: Filter; onChange: (f: Filter) => void; inView: Asset[]; rolls: Map<string, RollItem>; collections: Collection[];
}) {
  const uniq = (vs: string[]) => [...new Set(vs.filter(Boolean))].sort();
  const all = inView.map((a) => facts(a, rolls));
  // Offer each tag and every parent of it, so Places filters all places.
  const tags = uniq(inView.flatMap((a) => a.tags.flatMap((t) => t.split("|").map((_, i, p) => p.slice(0, i + 1).join("|")))));
  const set = (patch: Partial<Filter>) => onChange({ ...f, ...patch });
  const pick = (label: string, key: "stock" | "camera" | "tag", opts: string[]) => (
    <select aria-label={label} className={f[key] ? "on" : ""} value={f[key]} onChange={(e) => set({ [key]: e.target.value })}>
      <option value="">{label}</option>
      {opts.map((o) => <option key={o} value={o}>{key === "tag" ? o.split("|").join(" › ") : o}</option>)}
    </select>
  );
  return (
    <div className="filters">
      {pick("Any stock", "stock", uniq(all.map((x) => x.stock)))}
      {pick("Any camera", "camera", uniq(all.map((x) => x.camera)))}
      <select aria-label="Any collection" className={f.collection ? "on" : ""} value={f.collection} onChange={(e) => set({ collection: e.target.value })}>
        <option value="">Any collection</option>
        {collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      {pick("Any tag", "tag", tags)}
      <select aria-label="Rating" className={f.rating ? "on" : ""} value={f.rating} onChange={(e) => set({ rating: +e.target.value })}>
        <option value={0}>Any rating</option>
        {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{"★".repeat(n)}{n < 5 ? " or more" : ""}</option>)}
      </select>
      <input aria-label="From date" className={"mono" + (f.from ? " on" : "")} placeholder="From 2026-08" value={f.from} onChange={(e) => set({ from: e.target.value.trim() })} />
      <input aria-label="To date" className={"mono" + (f.to ? " on" : "")} placeholder="to 2026-09" value={f.to} onChange={(e) => set({ to: e.target.value.trim() })} />
      <button className="link" onClick={() => onChange(NO_FILTER)}>Clear</button>
    </div>
  );
}
