import { saveKit, type Gear, type Kit, type Stock } from "./api";

/** Plain editor for the kit lists. Every change is saved to `.fixer/kit.json` straight away. */
export default function KitScreen({ kit, onKit, onError }: { kit: Kit; onKit: (k: Kit) => void; onError: (e: string) => void }) {
  const save = (k: Kit) => { onKit(k); saveKit(k).catch((e) => onError(String(e))); };
  const blankStock: Stock = { maker: "", name: "", kind: "Colour negative", iso: 400 };
  const blankGear: Gear = { maker: "", model: "", nickname: "" };

  // Edits update local state on every key; the file is written when a field loses focus.
  const set = <K extends keyof Kit>(key: K, i: number, patch: Partial<Kit[K][number]>) =>
    onKit({ ...kit, [key]: kit[key].map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const remove = (key: keyof Kit, i: number) => save({ ...kit, [key]: kit[key].filter((_, j) => j !== i) });
  const persist = () => saveKit(kit).catch((e) => onError(String(e)));

  return (
    <div className="kit scroll">
      <h1>Kit</h1>
      <p className="muted small">Film stocks, cameras and lenses offered when you fill in a roll. Saved in the vault, in .fixer/kit.json.</p>

      <h2>Film stocks · {kit.stocks.length}</h2>
      <div className="ktable stocks">
        <span>Maker</span><span>Name</span><span>Type</span><span>Box ISO</span><span />
        {kit.stocks.map((s, i) => [
          <input key={`m${i}`} value={s.maker} onChange={(e) => set("stocks", i, { maker: e.target.value })} onBlur={persist} />,
          <input key={`n${i}`} value={s.name} onChange={(e) => set("stocks", i, { name: e.target.value })} onBlur={persist} />,
          <select key={`k${i}`} value={s.kind} onChange={(e) => save({ ...kit, stocks: kit.stocks.map((x, j) => (j === i ? { ...x, kind: e.target.value } : x)) })}>
            {["Colour negative", "B&W", "Slide", ""].map((k) => <option key={k} value={k}>{k || "—"}</option>)}
          </select>,
          <input key={`i${i}`} className="mono" value={s.iso || ""} onChange={(e) => set("stocks", i, { iso: parseInt(e.target.value) || 0 })} onBlur={persist} />,
          <button key={`x${i}`} className="link" title="Remove" onClick={() => remove("stocks", i)}>×</button>,
        ])}
      </div>
      <button onClick={() => save({ ...kit, stocks: [...kit.stocks, blankStock] })}>Add stock</button>

      {(["cameras", "lenses"] as const).map((key) => (
        <section key={key}>
          <h2>{key === "cameras" ? "Cameras" : "Lenses"} · {kit[key].length}</h2>
          <div className="ktable gear">
            <span>Maker</span><span>Model</span><span>Nickname</span><span />
            {kit[key].map((g, i) => [
              <input key={`m${i}`} value={g.maker} onChange={(e) => set(key, i, { maker: e.target.value })} onBlur={persist} />,
              <input key={`n${i}`} value={g.model} onChange={(e) => set(key, i, { model: e.target.value })} onBlur={persist} />,
              <input key={`k${i}`} value={g.nickname} placeholder="optional" onChange={(e) => set(key, i, { nickname: e.target.value })} onBlur={persist} />,
              <button key={`x${i}`} className="link" title="Remove" onClick={() => remove(key, i)}>×</button>,
            ])}
          </div>
          <button onClick={() => save({ ...kit, [key]: [...kit[key], blankGear] })}>Add {key === "cameras" ? "camera" : "lens"}</button>
        </section>
      ))}
    </div>
  );
}
