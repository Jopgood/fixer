import { useEffect, useState } from "react";
import { getAi, saveAi, setApiKey, type AiInfo } from "./api";

/** AI settings for this vault on this Mac. Off until the user turns it on. */
export default function AiScreen({ onError }: { onError: (e: string) => void }) {
  const [ai, setAi] = useState<AiInfo | null>(null);
  const [key, setKey] = useState("");
  const load = () => getAi().then(setAi).catch((e) => onError(String(e)));
  useEffect(() => { load(); }, []);
  if (!ai) return <div className="kit scroll" />;
  const save = (patch: Partial<AiInfo>) => {
    const next = { ...ai, ...patch };
    setAi(next);
    saveAi({ enabled: next.enabled, model: next.model, sendTags: next.sendTags }).catch((e) => onError(String(e)));
  };
  const storeKey = (k: string) => setApiKey(k).then(() => { setKey(""); load(); }).catch((e) => onError(String(e)));

  return (
    <div className="kit scroll ai">
      <h1>AI suggestions</h1>
      <p className="muted small">Claude can suggest tags, a caption and a place for each frame. You accept or reject every suggestion; nothing is written as fact until you do. These settings are for this vault on this Mac only.</p>

      <label className="check"><input type="checkbox" checked={ai.enabled} onChange={(e) => save({ enabled: e.target.checked })} />
        Turn on AI suggestions</label>

      <h2>API key</h2>
      <p className="muted small">An Anthropic API key, from console.anthropic.com. Kept in your Mac's Keychain, never in the vault.</p>
      {ai.hasKey ? (
        <div className="row gap"><span className="moss">Key saved</span><button className="link" onClick={() => storeKey("")}>Remove</button></div>
      ) : (
        <form className="row gap" onSubmit={(e) => { e.preventDefault(); if (key.trim()) storeKey(key); }}>
          <input id="api-key" type="password" autoComplete="off" placeholder="sk-ant-…" value={key} onChange={(e) => setKey(e.target.value)} style={{ width: 320 }} />
          <button type="submit" disabled={!key.trim()}>Save key</button>
        </form>
      )}

      <h2>Model</h2>
      <div className="models">
        {ai.models.map((m) => (
          <label key={m.id} className="check">
            <input type="radio" name="model" checked={ai.model === m.id} onChange={() => save({ model: m.id })} />
            <span className="grow">{m.label}</span><span className="muted mono small">≈ ${m.perRoll.toFixed(2)} a 36-frame roll</span>
          </label>
        ))}
      </div>

      <h2>What is sent</h2>
      <ul className="muted small sent">
        <li>A 1024-pixel copy of each frame you choose, with all metadata removed (no GPS, no EXIF)</li>
        <li>The roll's film stock, and the names and places of its collections</li>
        <li>Never your original files, file or folder names, or anything about you</li>
      </ul>
      <label className="check"><input type="checkbox" checked={ai.sendTags} onChange={(e) => save({ sendTags: e.target.checked })} />
        Also send my 200 most-used tags, so Claude reuses them</label>
    </div>
  );
}
