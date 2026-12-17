import { useLocation } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { BrowserHeader } from "@/components/browser/browser-header";
import { BrowserTopbar, type Crumbs } from "@/components/browser/browser-topbar";
import { FilterBar } from "@/components/browser/filter-bar";
import { Loupe } from "@/components/browser/loupe";
import { PhotoGrid } from "@/components/browser/photo-grid";
import { SuggestBanner } from "@/components/browser/suggest-banner";
import { DetailPanel } from "@/components/detail/detail-panel";
import { useBrowseSearch } from "@/hooks/use-browse-search";
import { useBrowserHotkeys } from "@/hooks/use-browser-hotkeys";
import { useEditTargets } from "@/hooks/use-edit-targets";
import { useViewAssets } from "@/hooks/use-view-assets";
import { useUi } from "@/stores/ui-store";

type PhotoBrowserProps = {
  crumbs: Crumbs;
  title: ReactNode;
  /** Under the title. */
  header?: ReactNode;
  /** All · Favourites · Untagged. Off where it would repeat the view. */
  showTabs?: boolean;
  /** Label tiles by frame number (a roll). */
  frameNumbers?: boolean;
  emptyMessage: string;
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
  title,
  header,
  showTabs = true,
  frameNumbers = false,
  emptyMessage,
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
    <div className="flex min-h-0 flex-1">
      <main className="flex min-w-0 flex-1 flex-col">
        <BrowserTopbar crumbs={crumbs} />
        {filter && <FilterBar filter={filter} />}
        <SuggestBanner />
        {showLoupe && <Loupe asset={focused} />}
        <PhotoGrid
          assets={visible}
          header={
            <BrowserHeader title={title} showTabs={showTabs}>
              {header}
            </BrowserHeader>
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
