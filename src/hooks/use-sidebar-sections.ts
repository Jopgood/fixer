import { useLibraryCounts } from "@/hooks/use-library-counts";
import { useCollections } from "@/lib/api/collections";
import { useOpenReviews } from "@/lib/api/reviews";
import { useSavedViews } from "@/lib/api/saved-views";
import { useChangeSidebarOrder, useSavedSidebarOrder } from "@/lib/api/sidebar";
import { arrange, moveItem, type SidebarSection } from "@/lib/sidebar-order";

const VIEWS = [
  { id: "all", name: "All photos" },
  { id: "favourites", name: "Favourites" },
  { id: "review", name: "To review" },
  { id: "suggestions", name: "Suggestions" },
] as const;

/** The sidebar's sections, each in the person's own order. */
export function useSidebarSections() {
  const saved = useSavedSidebarOrder();
  const change = useChangeSidebarOrder();
  const collections = useCollections();
  const savedViews = useSavedViews();
  const { waiting } = useLibraryCounts();
  const toReview = useOpenReviews().length;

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
      reordered: saved[key].length > 0,
      reset: () => change((order) => ({ ...order, [key]: [] })),
    };
  };

  return {
    views: section("views", [...VIEWS], ({ id }) =>
      id === "suggestions" ? waiting > 0 : id === "review" ? toReview > 0 : true,
    ),
    savedViews: section("savedViews", savedViews),
    collections: section("collections", collections),
  };
}
