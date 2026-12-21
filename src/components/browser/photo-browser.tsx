import { useLocation } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { BrowserTabs } from "@/components/browser/browser-tabs";
import { BrowserTopbar, type Crumbs } from "@/components/browser/browser-topbar";
import { FilterBar } from "@/components/browser/filter-bar";
import { Loupe } from "@/components/browser/loupe";
import { PhotoGrid } from "@/components/browser/photo-grid";
import { SmartSearchBanner } from "@/components/browser/smart-search-banner";
import { SuggestBanner } from "@/components/browser/suggest-banner";
import { DetailPanel } from "@/components/detail/detail-panel";
import { useBrowseSearch } from "@/hooks/use-browse-search";
import { useBrowserHotkeys } from "@/hooks/use-browser-hotkeys";
import { useEditTargets } from "@/hooks/use-edit-targets";
import { useViewAssets } from "@/hooks/use-view-assets";
import { useUi } from "@/stores/ui-store";

type PhotoBrowserProps = {
  crumbs: Crumbs;
  /** The crumb's page unless given. */
  title?: ReactNode;
  /** Under the title: a roll's chips, the suggestion groups. */
  header?: ReactNode;
  /** All · Favourites · Untagged. Off where it would repeat the view. */
  showTabs?: boolean;
  /** Label tiles by frame number (a roll). */
  frameNumbers?: boolean;
  emptyMessage?: string;
  /** The detail panel while nothing is selected: the roll or collection itself. */
  idlePanel?: ReactNode;
};

/**
 * The screen every grid view shares: top bar, filters, the grid (or one
 * photo large), and the detail panel. Which photos it shows comes from the
 * route, through `useViewAssets`; each route supplies only its own framing.
 */
export function PhotoBrowser({
  crumbs,
  title = crumbs.page,
  header,
  showTabs = true,
  frameNumbers = false,
  emptyMessage = "Nothing here.",
  idlePanel,
}: PhotoBrowserProps) {
  useBrowserHotkeys();
  const { visible } = useViewAssets();
  const { focused } = useEditTargets();
  const { tab, filter } = useBrowseSearch();
  const loupe = useUi((s) => s.loupe);
  const pathname = useLocation({ select: (location) => location.pathname });
  const showLoupe = loupe && focused !== null;

  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <main className="flex min-w-0 flex-1 flex-col">
        <BrowserTopbar crumbs={crumbs} />
        {filter && <FilterBar filter={filter} />}
        <SmartSearchBanner />
        <SuggestBanner />
        {showLoupe && <Loupe key={focused.id} asset={focused} />}
        <PhotoGrid
          assets={visible}
          header={
            <header className="flex flex-col gap-3.5 px-5 pt-5">
              <h1 className="text-xl font-semibold tracking-tight wrap-anywhere">{title}</h1>
              {header}
              {showTabs && (
                <div className="border-b pb-3">
                  <BrowserTabs />
                </div>
              )}
            </header>
          }
          emptyMessage={emptyMessage}
          frameNumbers={frameNumbers}
          hidden={showLoupe}
          scrollResetKey={`${pathname}:${tab}`}
        />
      </main>
      <DetailPanel idle={idlePanel} />
    </div>
  );
}
