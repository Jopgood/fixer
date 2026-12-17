import { useQuery } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { recentVaultsQueryOptions, useOpenVault } from "@/lib/api/vault";
import { reported } from "@/lib/query-client";
import { pickFolder } from "@/lib/tauri";
import { vaultStore } from "@/stores/vault-store";

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    if (vaultStore.state.vault) throw redirect({ to: "/photos" });
  },
  component: Welcome,
});

/** No vault open: make one, open one, or pick a recent one. */
function Welcome() {
  const { data: recent = [] } = useQuery(recentVaultsQueryOptions);
  const openVault = useOpenVault();
  const navigate = useNavigate();

  const open = (path: string, create = false) =>
    openVault
      .mutateAsync({ path, create })
      .then(() => navigate({ to: "/photos" }))
      .catch(reported);

  const choose = async (create: boolean) => {
    const folder = await pickFolder(
      create ? "Choose or make a folder for the vault" : "Choose a vault folder",
    ).catch(() => null);
    if (folder) await open(folder, create);
  };

  return (
    <main data-tauri-drag-region className="mx-auto flex h-full max-w-[480px] flex-col gap-3 pt-[18vh]">
      <h1 className="text-[28px] font-bold">Fixer</h1>
      <p className="text-muted-foreground">Your photos live in a vault: a folder you choose.</p>
      <div className="mt-2 flex gap-2">
        <Button onClick={() => void choose(true)}>Create a new vault</Button>
        <Button variant="secondary" className="border border-input" onClick={() => void choose(false)}>
          Open an existing vault
        </Button>
      </div>
      {recent.length > 0 && (
        <section className="mt-6 flex flex-col gap-1">
          <h2 className="text-xs font-bold text-muted-foreground">Recent</h2>
          {recent.map((path) => (
            <Button
              key={path}
              variant="outline"
              className="justify-start truncate border-border bg-panel font-mono text-[11px] font-normal dark:bg-panel"
              onClick={() => void open(path)}
            >
              {path}
            </Button>
          ))}
        </section>
      )}
    </main>
  );
}
