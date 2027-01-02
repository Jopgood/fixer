import { useFormatForDisplay } from "@tanstack/react-hotkeys";
import { Link } from "@tanstack/react-router";
import { useSelector } from "@tanstack/react-store";
import {
  FolderIcon,
  HeartIcon,
  ImagesIcon,
  ListFilterIcon,
  PackageIcon,
  PlusIcon,
  SlidersHorizontalIcon,
  SparkleIcon,
  SquareCheckIcon,
  Trash2Icon,
} from "lucide-react";

import { SidebarNavItem } from "@/components/app/sidebar-nav-item";
import { SidebarSortableMenu } from "@/components/app/sidebar-sortable-menu";
import { CollectionMenu } from "@/components/menu/collection-menu";
import { CommandContextMenu } from "@/components/menu/command-context-menu";
import { MenuCommands } from "@/components/menu/menu-commands";
import { SavedViewMenu } from "@/components/menu/saved-view-menu";
import { SourceMenu } from "@/components/menu/source-menu";
import { SourceIcon } from "@/components/sources/source-icon";
import { ConnectedDot } from "@/components/sources/connected-dot";
import { SyncStatus } from "@/components/sources/sync-status";
import { Button } from "@/components/ui/button";
import { ButtonTooltip } from "@/components/ui/button-tooltip";
import { Kbd } from "@/components/ui/kbd";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
} from "@/components/ui/sidebar";
import { useAllPhotos } from "@/hooks/use-all-photos";
import { useLibraryCommands } from "@/hooks/use-library-commands";
import { useLibraryCounts } from "@/hooks/use-library-counts";
import { useSavedViewCounts } from "@/hooks/use-saved-view-counts";
import { useSidebarSections } from "@/hooks/use-sidebar-sections";
import { useSyncingSourceId } from "@/lib/api/library";
import { useOpenReviews } from "@/lib/api/reviews";
import { useSources } from "@/lib/api/sources";
import type { Command } from "@/lib/commands";
import { searchOf } from "@/lib/saved-views";
import { SHORTCUTS } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { uiStore } from "@/stores/ui-store";
import { vaultStore } from "@/stores/vault-store";

const VIEW_LINKS = {
  all: { to: "/photos", Icon: ImagesIcon, iconClass: undefined },
  favourites: { to: "/favourites", Icon: HeartIcon, iconClass: undefined },
  review: { to: "/review", Icon: SquareCheckIcon, iconClass: "in-data-[status=active]:text-primary!" },
  suggestions: { to: "/suggestions", Icon: SparkleIcon, iconClass: "text-primary!" },
} as const;

const SETTINGS = [
  { to: "/kit", Icon: PackageIcon, label: "Kit" },
  { to: "/settings", Icon: SlidersHorizontalIcon, label: "Settings" },
] as const;

const resetOrder = ({ reordered, reset }: { reordered: boolean; reset: () => void }): Command => ({
  label: "Reset order",
  run: reset,
  enabled: reordered,
});

export function AppSidebar() {
  const vault = useSelector(vaultStore, (s) => s.vault);
  const { views, savedViews, collections } = useSidebarSections();
  const allPhotos = useAllPhotos();
  const counts = useLibraryCounts();
  const savedViewCounts = useSavedViewCounts();
  const openReviews = useOpenReviews();
  const sources = useSources();
  const syncingId = useSyncingSourceId();
  const { newCollection, addSource } = useLibraryCommands();
  const formatForDisplay = useFormatForDisplay();
  const viewCounts = { ...counts, review: openReviews.length, suggestions: counts.waiting };

  return (
    <Sidebar collapsible="none" className="bg-transparent pr-3">
      <SidebarHeader data-tauri-drag-region className="pt-7.5">
        <div data-tauri-drag-region className="flex h-8 items-center gap-2 px-2.5">
          <span title={vault?.path} className="flex-1 truncate text-sm font-semibold tracking-tight">
            {vault?.name}
          </span>
          <ButtonTooltip label="Command menu" shortcut={SHORTCUTS.commandMenu} side="bottom">
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-1"
              aria-label="Command menu"
              onClick={() => uiStore.actions.openCommandMenu()}
            >
              <Kbd className="bg-transparent font-mono">{formatForDisplay(SHORTCUTS.commandMenu)}</Kbd>
            </Button>
          </ButtonTooltip>
        </div>
      </SidebarHeader>

      <SidebarContent className="gap-0">
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarSortableMenu items={views.items} onMove={views.move}>
              {({ id, name }, dragged) => {
                const { to, Icon, iconClass } = VIEW_LINKS[id];
                return (
                  <SidebarNavItem
                    key={id}
                    count={viewCounts[id]}
                    dragged={dragged}
                    menu={views.reordered && <MenuCommands sections={[[resetOrder(views)]]} />}
                  >
                    <Link to={to} search={id === "all" ? allPhotos.search : {}}>
                      <Icon className={iconClass} />
                      <span>{name}</span>
                    </Link>
                  </SidebarNavItem>
                );
              }}
            </SidebarSortableMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <CommandContextMenu content={<MenuCommands sections={[[addSource]]} />}>
            <SidebarGroupLabel className="h-7 font-normal text-muted-foreground">Sources</SidebarGroupLabel>
          </CommandContextMenu>
          <ButtonTooltip label="Add source">
            <SidebarGroupAction onClick={addSource.run}>
              <PlusIcon />
              <span className="sr-only">Add source</span>
            </SidebarGroupAction>
          </ButtonTooltip>
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {sources.map((source) => (
                <SidebarNavItem key={source.id} menu={<SourceMenu source={source} />}>
                  <Link to="/sources/$sourceId" params={{ sourceId: source.id }}>
                    <SourceIcon path={source.path} linked={source.linked} />
                    <span className={cn("flex-1 truncate", !source.connected && "text-muted-foreground")}>
                      {source.name}
                    </span>
                    {source.id === syncingId ? <SyncStatus /> : source.connected && <ConnectedDot />}
                  </Link>
                </SidebarNavItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {savedViews.items.length > 0 && (
          <SidebarGroup>
            <CommandContextMenu content={<MenuCommands sections={[[resetOrder(savedViews)]]} />}>
              <SidebarGroupLabel className="h-7 font-normal text-muted-foreground">Views</SidebarGroupLabel>
            </CommandContextMenu>
            <SidebarGroupContent>
              <SidebarSortableMenu items={savedViews.items} onMove={savedViews.move}>
                {(view, dragged) => (
                  <SidebarNavItem
                    key={view.id}
                    count={savedViewCounts.get(view.id)}
                    dragged={dragged}
                    menu={<SavedViewMenu view={view} />}
                  >
                    <Link
                      to="/views/$viewId"
                      params={{ viewId: view.id }}
                      search={searchOf(view)}
                      activeOptions={{ includeSearch: false }}
                    >
                      <ListFilterIcon />
                      <span>{view.name}</span>
                    </Link>
                  </SidebarNavItem>
                )}
              </SidebarSortableMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        <SidebarGroup>
          <CommandContextMenu
            content={<MenuCommands sections={[[newCollection], [resetOrder(collections)]]} />}
          >
            <SidebarGroupLabel className="h-7 font-normal text-muted-foreground">
              Collections
            </SidebarGroupLabel>
          </CommandContextMenu>
          <ButtonTooltip label="New collection">
            <SidebarGroupAction onClick={newCollection.run}>
              <PlusIcon />
              <span className="sr-only">New collection</span>
            </SidebarGroupAction>
          </ButtonTooltip>
          <SidebarGroupContent>
            <SidebarSortableMenu items={collections.items} onMove={collections.move}>
              {(collection, dragged) => (
                <SidebarNavItem
                  key={collection.id}
                  count={counts.byCollection.get(collection.id) ?? 0}
                  dragged={dragged}
                  menu={<CollectionMenu collection={collection} />}
                >
                  <Link to="/collections/$collectionId" params={{ collectionId: collection.id }}>
                    <FolderIcon />
                    <span>{collection.name}</span>
                  </Link>
                </SidebarNavItem>
              )}
            </SidebarSortableMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu className="gap-0.5">
          <SidebarNavItem count={counts.deleted}>
            <Link to="/deleted" data-bin>
              <Trash2Icon />
              <span>Recently Deleted</span>
            </Link>
          </SidebarNavItem>
          {SETTINGS.map(({ to, Icon, label }) => (
            <SidebarNavItem key={to}>
              <Link to={to}>
                <Icon />
                <span>{label}</span>
              </Link>
            </SidebarNavItem>
          ))}
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
