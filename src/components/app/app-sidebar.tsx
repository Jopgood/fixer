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
import { Kbd } from "@/components/ui/kbd";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
} from "@/components/ui/sidebar";
import { useLibraryCounts } from "@/hooks/use-library-counts";
import { useNewCollection } from "@/hooks/use-new-collection";
import { useCollections } from "@/lib/api/collections";
import { useRolls } from "@/lib/api/rolls";
import { uiStore } from "@/stores/ui-store";
import { vaultStore } from "@/stores/vault-store";

/** The places in a vault: library views, rolls, collections, settings. */
export function AppSidebar() {
  const vault = useSelector(vaultStore, (s) => s.vault);
  const rolls = useRolls();
  const collections = useCollections();
  const counts = useLibraryCounts();
  const newCollection = useNewCollection();

  return (
    <Sidebar collapsible="none" className="bg-transparent pr-3">
      <SidebarHeader data-tauri-drag-region className="pt-7.5">
        <div data-tauri-drag-region className="flex h-8 items-center gap-2 px-2.5">
          <span title={vault?.path} className="flex-1 truncate text-sm font-semibold tracking-tight">
            {vault?.name}
          </span>
          <button
            type="button"
            title="Command menu"
            onClick={() => uiStore.actions.openCommandMenu()}
          >
            <Kbd className="bg-transparent font-mono">⌘K</Kbd>
          </button>
        </div>
      </SidebarHeader>

      <SidebarContent className="gap-0">
        <SidebarGroup>
          <SidebarMenu className="gap-0.5">
            <SidebarNavItem count={counts.all}>
              <Link to="/photos">
                <ImagesIcon />
                <span>All photos</span>
              </Link>
            </SidebarNavItem>
            <SidebarNavItem count={counts.favourites}>
              <Link to="/favourites">
                <HeartIcon />
                <span>Favourites</span>
              </Link>
            </SidebarNavItem>
            <SidebarNavItem count={counts.digital}>
              <Link to="/digital">
                <CameraIcon />
                <span>Digital</span>
              </Link>
            </SidebarNavItem>
            {counts.waiting > 0 && (
              <SidebarNavItem count={counts.waiting}>
                <Link to="/suggestions">
                  <SparkleIcon className="text-primary!" />
                  <span>Suggestions</span>
                </Link>
              </SidebarNavItem>
            )}
          </SidebarMenu>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel className="h-7 font-normal text-muted-foreground">Rolls</SidebarGroupLabel>
          {rolls.length === 0 && (
            <p className="px-2.5 text-[11px] text-muted-foreground">
              Import film scans, then choose Make a roll.
            </p>
          )}
          <SidebarMenu className="gap-0.5">
            {rolls.map((roll) => (
              <SidebarNavItem key={roll.id} count={roll.count}>
                <Link to="/rolls/$rollId" params={{ rollId: roll.id }}>
                  {roll.stock ? <DiscIcon /> : <CircleDashedIcon aria-label="Draft: no film stock yet" />}
                  <span className="font-mono text-xs">{roll.name}</span>
                </Link>
              </SidebarNavItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel className="h-7 font-normal text-muted-foreground">Collections</SidebarGroupLabel>
          <SidebarGroupAction title="New collection" onClick={() => void newCollection()}>
            <PlusIcon />
            <span className="sr-only">New collection</span>
          </SidebarGroupAction>
          <SidebarMenu className="gap-0.5">
            {collections.map((collection) => (
              <SidebarNavItem key={collection.id} count={counts.byCollection.get(collection.id) ?? 0}>
                <Link to="/collections/$collectionId" params={{ collectionId: collection.id }}>
                  <FolderIcon />
                  <span>{collection.name}</span>
                </Link>
              </SidebarNavItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu className="gap-0.5">
          <SidebarNavItem>
            <Link to="/kit">
              <PackageIcon />
              <span>Kit</span>
            </Link>
          </SidebarNavItem>
          <SidebarNavItem>
            <Link to="/settings/ai">
              <SlidersHorizontalIcon />
              <span>AI settings</span>
            </Link>
          </SidebarNavItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
