import { useLibraryCounts } from "@/hooks/use-library-counts";
import { useCollections } from "@/lib/api/collections";
import { useRolls } from "@/lib/api/rolls";
import { useChangeSidebarOrder, useSavedSidebarOrder } from "@/lib/api/sidebar";
import { arrange, moveItem, type SidebarSection } from "@/lib/sidebar-order";

const VIEWS = [
  { id: "all", name: "All photos" },
  { id: "favourites", name: "Favourites" },
  { id: "digital", name: "Digital" },
  { id: "suggestions", name: "Suggestions" },
] as const;

/** The sidebar's sections, each in the person's own order. */
export function useSidebarSections() {
  const saved = useSavedSidebarOrder();
  const change = useChangeSidebarOrder();
  const rolls = useRolls();
  const collections = useCollections();
  const { waiting } = useLibraryCounts();

  const section = <T extends { id: string; name: string }>(
    key: SidebarSection,
    all: T[],
    isShown: (item: T) => boolean = () => true,
  ) => {
    const arranged = arrange(all, saved[key]);
    const items = arranged.filter(isShown);
    return {
      items,
      move: (from: number, to: number) =>
        change((order) => ({
          ...order,
          [key]: moveItem(
            // With nothing saved, a view that's hidden now would later count as new and come first.
            order[key].length ? order[key] : arranged.map((item) => item.id),
            items.map((item) => item.id),
            from,
            to,
          ),
        })),
      // Nothing offers a reset yet; it needs a home such as a context menu.
      reordered: saved[key].length > 0,
      reset: () => change((order) => ({ ...order, [key]: [] })),
    };
  };

  return {
    views: section("views", [...VIEWS], (view) => view.id !== "suggestions" || waiting > 0),
    rolls: section("rolls", rolls),
    collections: section("collections", collections),
  };
}
