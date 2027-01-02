import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

import { ActivityBar } from "@/components/app/activity-bar";
import { AppRail } from "@/components/app/app-rail";
import { AppSidebar } from "@/components/app/app-sidebar";
import { CommandMenu } from "@/components/app/command-menu";
import { SuggestConfirmDialog } from "@/components/ai/suggest-confirm-dialog";
import { NameViewDialog } from "@/components/browser/name-view-dialog";
import { PresentMode } from "@/components/present/present-mode";
import { FinishReviewDialog } from "@/components/review/finish-review-dialog";
import { AddSourceDialog } from "@/components/sources/add-source-dialog";
import { CopyLinksDialog } from "@/components/sources/copy-links-dialog";
import { DisconnectDialog } from "@/components/sources/disconnect-dialog";
import { ReplaceCopiesDialog } from "@/components/sources/replace-copies-dialog";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { useEmbedPhotosInBackground } from "@/hooks/use-embed-photos-in-background";
import { useResetOnNavigate } from "@/hooks/use-reset-on-navigate";
import { useSourceEvents } from "@/hooks/use-source-events";
import { useVaultSync } from "@/hooks/use-vault-sync";
import { useVaultHotkeys } from "@/hooks/use-vault-hotkeys";
import { aiSettingsQueryOptions } from "@/lib/api/ai-settings";
import { assetsQueryOptions } from "@/lib/api/assets";
import { collectionsQueryOptions } from "@/lib/api/collections";
import { kitQueryOptions } from "@/lib/api/kit";
import { recentlyDeletedQueryOptions } from "@/lib/api/recently-deleted";
import { reviewsQueryOptions } from "@/lib/api/reviews";
import { savedViewsQueryOptions } from "@/lib/api/saved-views";
import { sidebarOrderQueryOptions } from "@/lib/api/sidebar";
import { sourcesQueryOptions } from "@/lib/api/sources";
import { vaultStore } from "@/stores/vault-store";

/** Everything inside an open vault. Without one, back to the welcome screen. */
export const Route = createFileRoute("/_vault")({
  beforeLoad: () => {
    if (!vaultStore.state.vault) throw redirect({ to: "/" });
  },
  // Load the library before drawing it, so every view can read it directly.
  loader: ({ context: { queryClient } }) => {
    void queryClient.prefetchQuery(aiSettingsQueryOptions);
    return Promise.all([
      queryClient.ensureQueryData(assetsQueryOptions),
      queryClient.ensureQueryData(collectionsQueryOptions),
      queryClient.ensureQueryData(savedViewsQueryOptions),
      queryClient.ensureQueryData(kitQueryOptions),
      queryClient.ensureQueryData(sidebarOrderQueryOptions),
      queryClient.ensureQueryData(recentlyDeletedQueryOptions),
      queryClient.ensureQueryData(sourcesQueryOptions),
      queryClient.ensureQueryData(reviewsQueryOptions),
    ]);
  },
  component: VaultLayout,
});

function VaultLayout() {
  useVaultHotkeys();
  useResetOnNavigate();
  useEmbedPhotosInBackground();
  useVaultSync();
  useSourceEvents();

  return (
    <SidebarProvider
      className="h-svh min-h-0 py-2 pr-2"
      style={{ "--sidebar-width": "14.5rem" } as React.CSSProperties}
    >
      <AppRail />
      <AppSidebar />
      <SidebarInset className="relative min-w-0 flex-row overflow-hidden rounded-xl border bg-panel">
        <ActivityBar />
        <Outlet />
      </SidebarInset>
      <CommandMenu />
      <SuggestConfirmDialog />
      <FinishReviewDialog />
      <NameViewDialog />
      <AddSourceDialog />
      <DisconnectDialog />
      <ReplaceCopiesDialog />
      <CopyLinksDialog />
      <PresentMode />
    </SidebarProvider>
  );
}
