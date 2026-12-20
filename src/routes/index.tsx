import { useQuery } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";

import { RecentVault } from "@/components/app/recent-vault";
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

  const actions = [
    {
      title: "Create a new vault",
      text: "Make a folder for your photos and start importing.",
      label: "Create",
      variant: "default",
      create: true,
    },
    {
      title: "Open folder as vault",
      text: "Choose a vault you already have, on this Mac or in iCloud Drive.",
      label: "Open",
      variant: "secondary",
      create: false,
    },
  ] as const;

  return (
    <div className="flex h-full">
      <aside
        data-tauri-drag-region
        className="flex w-[300px] flex-none flex-col border-r border-border bg-panel pt-11"
      >
        <h2 className="px-4 pb-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
          Recent vaults
        </h2>
        <nav className="flex flex-col gap-0.5 overflow-y-auto px-2">
          {recent.map((path) => (
            <RecentVault key={path} path={path} onOpen={() => void open(path)} />
          ))}
          {recent.length === 0 && <p className="px-2.5 py-2 text-muted-foreground">None yet.</p>}
        </nav>
      </aside>
      <main data-tauri-drag-region className="flex flex-1 flex-col items-center justify-center gap-10 p-12">
        <div className="flex flex-col items-center gap-3.5">
          <svg width="64" height="64" viewBox="0 0 44 44" fill="none" aria-hidden="true">
            <rect x="1" y="1" width="42" height="42" rx="11" className="fill-primary" />
            <circle cx="22" cy="22" r="10" strokeWidth="3" className="stroke-background" />
            <circle cx="22" cy="22" r="3.5" className="fill-background" />
          </svg>
          <h1 className="text-[28px] font-bold tracking-tight">Fixer</h1>
        </div>
        <div className="flex w-[480px] flex-col divide-y divide-border rounded-xl border border-border bg-panel">
          {actions.map(({ title, text, label, variant, create }) => (
            <div key={title} className="flex items-center gap-6 px-5 py-4.5">
              <div className="flex flex-1 flex-col gap-1">
                <span className="font-semibold">{title}</span>
                <span className="text-xs text-muted-foreground">{text}</span>
              </div>
              <Button variant={variant} onClick={() => void choose(create)}>
                {label}
              </Button>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
