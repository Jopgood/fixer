import { useState } from "react";

export type Command = { label: string; keys?: string; run: () => void };

/** ⌘K: type to filter, arrows to move, Return to run, Esc to close. */
export default function Commands({ commands, initial = "", onClose }: { commands: Command[]; initial?: string; onClose: () => void }) {
  const [q, setQ] = useState(initial);
  const [i, setI] = useState(0);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = commands.filter((c) => words.every((w) => c.label.toLowerCase().includes(w)));
  const at = Math.min(i, shown.length - 1);
  const run = (c?: Command) => { if (c) { onClose(); c.run(); } };
  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="cmdk" onMouseDown={(e) => e.stopPropagation()}>
        <input autoFocus placeholder="Type a command…" value={q}
          onChange={(e) => { setQ(e.target.value); setI(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setI((at + 1) % shown.length); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setI((at - 1 + shown.length) % shown.length); }
            else if (e.key === "Enter") run(shown[at]);
            else if (e.key === "Escape") onClose();
            e.stopPropagation();
          }} />
        <div className="cmd-list">
          {shown.length === 0 && <div className="cmd muted">No matching command</div>}
          {shown.map((c, j) => (
            <div key={c.label} className={"cmd" + (j === at ? " on" : "")} onMouseMove={() => setI(j)} onClick={() => run(c)}>
              <span className="grow">{c.label}</span>{c.keys && <span className="mono small muted">{c.keys}</span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
