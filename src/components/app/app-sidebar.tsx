import { useFormatForDisplay } from "@tanstack/react-hotkeys";
import { Link } from "@tanstack/react-router";
import { useSelector } from "@tanstack/react-store";
import {
  CameraIcon,
  CircleDashedIcon,
  DiscIcon,
  FolderIcon,
  HeartIcon,
  ImagesIcon,
  PackageIcon,
  PlusIcon,
  SlidersHorizontalIcon,
  SparkleIcon,
} from "lucide-react";

import { SidebarNavItem } from "@/components/app/sidebar-nav-item";
import { SidebarSortableMenu } from "@/components/app/sidebar-sortable-menu";
import { CollectionMenu } from "@/components/menu/collection-menu";
import { CommandContextMenu } from "@/components/menu/command-context-menu";
import { MenuCommands } from "@/components/menu/menu-commands";
import { RollMenu } from "@/components/menu/roll-menu";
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
import { useImportPhotos } from "@/hooks/use-import-photos";
import { useLibraryCounts } from "@/hooks/use-library-counts";
import { useNewCollection } from "@/hooks/use-new-collection";
import { useSidebarSections } from "@/hooks/use-sidebar-sections";
import type { Command } from "@/lib/commands";
import { SHORTCUTS } from "@/lib/shortcuts";
import { uiStore } from "@/stores/ui-store";
import { vaultStore } from "@/stores/vault-store";

const VIEW_LINKS = {
  all: { to: "/photos", Icon: ImagesIcon, iconClass: undefined },
  favourites: { to: "/favourites", Icon: HeartIcon, iconClass: undefined },
  digital: { to: "/digital", Icon: CameraIcon, iconClass: undefined },
  suggestions: { to: "/suggestions", Icon: SparkleIcon, iconClass: "text-primary!" },
} as const;

const SETTINGS = [
  { to: "/kit", Icon: PackageIcon, label: "Kit" },
  { to: "/settings/ai", Icon: SlidersHorizontalIcon, label: "AI settings" },
] as const;

const resetOrder = ({ reordered, reset }: { reordered: boolean; reset: () => void }): Command => ({
  label: "Reset order",
  run: reset,
  enabled: reordered,
});

export function AppSidebar() {
  const vault = useSelector(vaultStore, (s) => s.vault);
  const { views, rolls, collections } = useSidebarSections();
  const counts = useLibraryCounts();
  const newCollection = useNewCollection();
  const importPhotos = useImportPhotos();
  const formatForDisplay = useFormatForDisplay();
  const viewCounts = { ...counts, suggestions: counts.waiting };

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
                    <Link to={to}>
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
          <CommandContextMenu
            content={
              <MenuCommands
                sections={[
                  [{ label: "Import folder…", run: () => void importPhotos() }],
                  [resetOrder(rolls)],
                ]}
              />
            }
          >
            <SidebarGroupLabel className="h-7 font-normal text-muted-foreground">Rolls</SidebarGroupLabel>
          </CommandContextMenu>
          <SidebarGroupContent>
            {rolls.items.length === 0 && (
              <p className="px-2.5 text-[11px] text-muted-foreground">
                Import film scans, then choose Make a roll.
              </p>
            )}
            <SidebarSortableMenu items={rolls.items} onMove={rolls.move}>
              {(roll, dragged) => (
                <SidebarNavItem
                  key={roll.id}
                  count={roll.count}
                  dragged={dragged}
                  menu={<RollMenu roll={roll} />}
                >
                  <Link to="/rolls/$rollId" params={{ rollId: roll.id }}>
                    {roll.stock ? <DiscIcon /> : <CircleDashedIcon aria-label="Draft: no film stock yet" />}
                    <span className="font-mono text-xs">{roll.name}</span>
                  </Link>
                </SidebarNavItem>
              )}
            </SidebarSortableMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <CommandContextMenu
            content={
              <MenuCommands
                sections={[
                  [{ label: "New collection", run: () => void newCollection() }],
                  [resetOrder(collections)],
                ]}
              />
            }
          >
            <SidebarGroupLabel className="h-7 font-normal text-muted-foreground">
              Collections
            </SidebarGroupLabel>
          </CommandContextMenu>
          <ButtonTooltip label="New collection">
            <SidebarGroupAction onClick={() => void newCollection()}>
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
