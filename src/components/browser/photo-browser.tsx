import { useLocation } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import { BrowserTopbar, type Crumbs } from "@/components/browser/browser-topbar";
import { FilterBar } from "@/components/browser/filter-bar";
import type { GridEmptyProps } from "@/components/browser/grid-empty";
import { Loupe } from "@/components/browser/loupe";
import { PhotoGrid } from "@/components/browser/photo-grid";
import { SavedViewBar } from "@/components/browser/saved-view-bar";
import { SmartSearchBanner } from "@/components/browser/smart-search-banner";
import { SuggestBanner } from "@/components/browser/suggest-banner";
import { StartReviewButton } from "@/components/review/start-review-button";
import { CommandContextMenu } from "@/components/menu/command-context-menu";
import { PhotoMenu } from "@/components/menu/photo-menu";
import { DetailPanel } from "@/components/detail/detail-panel";
import { SidebarProvider } from "@/components/ui/sidebar";
import { useBrowseSearch } from "@/hooks/use-browse-search";
import { useBrowserHotkeys } from "@/hooks/use-browser-hotkeys";
import { useCurrentView } from "@/hooks/use-current-view";
import { useDetailPanel } from "@/hooks/use-detail-panel";
import { useEditTargets } from "@/hooks/use-edit-targets";
import { useStartReviewCommands } from "@/hooks/use-start-review-commands";
import { useViewAssets } from "@/hooks/use-view-assets";
import { photoMenuTarget } from "@/lib/context-menu";
import type { QuickFilterId } from "@/lib/quick-filters";
import { selectionStore } from "@/stores/selection-store";
import { uiStore, useUi } from "@/stores/ui-store";

type PhotoBrowserProps = {
  crumbs: Crumbs;
  titleMenu?: ReactNode;
  /** Under the title: a collection's chips, the suggestion groups. */
  header?: ReactNode;
  /** The one-click filters to offer here; those that wouldn't narrow the view are left out. */
  quickFilters: readonly QuickFilterId[];
  /** What to say when the view itself holds nothing. */
  empty?: GridEmptyProps;
  /** The detail panel while nothing is selected: the collection itself. */
  idlePanel?: ReactNode;
};

function openLarge(id: number) {
  selectionStore.actions.focus(id);
  uiStore.actions.setLoupe(true);
}

/**
 * The screen every grid view shares: top bar, filters, the grid (or one
 * photo large), and the detail panel. Which photos it shows comes from the
 * route, through `useViewAssets`; each route supplies only its own framing.
 */
export function PhotoBrowser({
  crumbs,
  titleMenu,
  header,
  quickFilters,
  empty,
  idlePanel,
}: PhotoBrowserProps) {
  useBrowserHotkeys();
  const { visible } = useViewAssets();
  const { focused } = useEditTargets();
  const { quick } = useBrowseSearch();
  const startReview = useStartReviewCommands();
  const view = useCurrentView();
  const loupe = useUi((s) => s.loupe);
  const { open: detailOpen, setOpen: setDetailOpen } = useDetailPanel();
  const pathname = useLocation({ select: (location) => location.pathname });
  const heading = (
    <h1 className="self-start text-xl font-semibold tracking-tight wrap-anywhere">{crumbs.page}</h1>
  );
  const showLoupe = loupe && focused !== null;

  // Its photo was filtered away; left on, the next click would open large.
  const loupeLost = loupe && focused === null;
  useEffect(() => {
    if (loupeLost) uiStore.actions.setLoupe(false);
  }, [loupeLost]);

  return (
    <SidebarProvider
      open={detailOpen}
      onOpenChange={setDetailOpen}
      // The grid takes its new width at once and only the panel slides, so tiles aren't resized every frame.
      className="min-h-0 min-w-0 flex-1 flex-col [&_[data-slot=sidebar-gap]]:transition-none"
      style={{ "--sidebar-width": "308px" } as React.CSSProperties}
    >
      <BrowserTopbar crumbs={crumbs}>
        {view?.kind !== "deleted" && <StartReviewButton command={startReview.inView} />}
      </BrowserTopbar>
      {view?.kind === "saved" ? (
        <SavedViewBar quickFilters={quickFilters} />
      ) : (
        <FilterBar quickFilters={quickFilters} />
      )}
      {/* Clip rather than hide: focusing a field while the panel slides in would scroll a hidden overflow. */}
      <div className="relative flex min-h-0 flex-1 overflow-clip">
        <div className="flex min-w-0 flex-1 flex-col">
          <SmartSearchBanner />
          <SuggestBanner />
          {showLoupe && (
            <CommandContextMenu content={<PhotoMenu />}>
              <div {...photoMenuTarget(focused.id)} className="flex min-h-0 flex-1 flex-col">
                <Loupe key={focused.id} asset={focused} />
              </div>
            </CommandContextMenu>
          )}
          <PhotoGrid
            assets={visible}
            header={
              <header className="flex flex-col gap-3.5 px-5 pt-5">
                {titleMenu ? <CommandContextMenu content={titleMenu}>{heading}</CommandContextMenu> : heading}
                {header}
              </header>
            }
            empty={empty}
            menu={<PhotoMenu />}
            onOpen={openLarge}
            hidden={showLoupe}
            scrollResetKey={`${pathname}:${quick ?? ""}`}
          />
        </div>
        <DetailPanel idle={idlePanel} />
      </div>
    </SidebarProvider>
  );
}
