import { useFormatForDisplay } from "@tanstack/react-hotkeys";
import { Link, type LinkProps } from "@tanstack/react-router";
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
  type LucideIcon,
} from "lucide-react";

import { SidebarNavItem } from "@/components/app/sidebar-nav-item";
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
import { useLibraryCounts } from "@/hooks/use-library-counts";
import { useNewCollection } from "@/hooks/use-new-collection";
import { useCollections } from "@/lib/api/collections";
import { useRolls } from "@/lib/api/rolls";
import { SHORTCUTS } from "@/lib/shortcuts";
import { uiStore } from "@/stores/ui-store";
import { vaultStore } from "@/stores/vault-store";

type NavLink = { to: LinkProps["to"]; Icon: LucideIcon; label: string; count?: number; iconClass?: string };

const navItem = ({ to, Icon, label, count, iconClass }: NavLink) => (
  <SidebarNavItem key={to} count={count}>
    <Link to={to}>
      <Icon className={iconClass} />
      <span>{label}</span>
    </Link>
  </SidebarNavItem>
);

const SETTINGS: NavLink[] = [
  { to: "/kit", Icon: PackageIcon, label: "Kit" },
  { to: "/settings/ai", Icon: SlidersHorizontalIcon, label: "AI settings" },
];

export function AppSidebar() {
  const vault = useSelector(vaultStore, (s) => s.vault);
  const rolls = useRolls();
  const collections = useCollections();
  const counts = useLibraryCounts();
  const newCollection = useNewCollection();
  const formatForDisplay = useFormatForDisplay();

  const views: NavLink[] = [
    { to: "/photos", Icon: ImagesIcon, label: "All photos", count: counts.all },
    { to: "/favourites", Icon: HeartIcon, label: "Favourites", count: counts.favourites },
    { to: "/digital", Icon: CameraIcon, label: "Digital", count: counts.digital },
  ];
  if (counts.waiting > 0) {
    views.push({
      to: "/suggestions",
      Icon: SparkleIcon,
      label: "Suggestions",
      count: counts.waiting,
      iconClass: "text-primary!",
    });
  }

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
            <SidebarMenu className="gap-0.5">{views.map(navItem)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel className="h-7 font-normal text-muted-foreground">Rolls</SidebarGroupLabel>
          <SidebarGroupContent>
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
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel className="h-7 font-normal text-muted-foreground">Collections</SidebarGroupLabel>
          <ButtonTooltip label="New collection">
            <SidebarGroupAction onClick={() => void newCollection()}>
              <PlusIcon />
              <span className="sr-only">New collection</span>
            </SidebarGroupAction>
          </ButtonTooltip>
          <SidebarGroupContent>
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
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu className="gap-0.5">{SETTINGS.map(navItem)}</SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
