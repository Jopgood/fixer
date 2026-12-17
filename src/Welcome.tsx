import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { createVault, openVault, recentVaults, type Vault } from "./api";

export default function Welcome({ onOpen }: { onOpen: (v: Vault) => void }) {
  const [recent, setRecent] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    recentVaults().then(setRecent).catch((e) => setError(String(e)));
  }, []);

  const go = (fn: (p: string) => Promise<Vault>) => (path: string | null) =>
    path ? fn(path).then(onOpen).catch((e) => setError(String(e))) : undefined;

  const pick = async (create: boolean) => {
    setError(null);
    const dir = await open({
      directory: true,
      title: create ? "Choose or make a folder for the vault" : "Choose a vault folder",
    }).catch((e) => (setError(String(e)), null));
    go(create ? createVault : openVault)(typeof dir === "string" ? dir : null);
  };

  return (
    <main className="welcome" data-tauri-drag-region>
      <h1>Fixer</h1>
      <p className="muted">Your photos live in a vault: a folder you choose.</p>
      <div className="row">
        <button className="primary" onClick={() => pick(true)}>Create a new vault</button>
        <button onClick={() => pick(false)}>Open an existing vault</button>
      </div>
      {error && <p className="error">{error}</p>}
      {recent.length > 0 && (
        <section className="recent">
          <h2>Recent</h2>
          {recent.map((p) => (
            <button key={p} className="recent-item mono" onClick={() => go(openVault)(p)}>{p}</button>
          ))}
        </section>
      )}
    </main>
  );
}
