import { useSavedViews } from "@/lib/api/saved-views";
import type { Command } from "@/lib/commands";
import { conditionLabel } from "@/lib/filters";
import { pluralize } from "@/lib/format";
import { QUICK_FILTERS } from "@/lib/quick-filters";
import { narrowingOf, sameNarrowing } from "@/lib/saved-views";

import { useBrowseSearch } from "@/hooks/use-browse-search";
import { useEditTargets } from "@/hooks/use-edit-targets";
import { useFilterNames } from "@/hooks/use-filter-names";
import { useReviewOf } from "@/hooks/use-review-of";
import { useViewAssets } from "@/hooks/use-view-assets";

const TITLES = { all: "All photos", favourites: "Favourites", suggestions: "Suggestions" };

const NOT_NARROWED = { quick: undefined, filter: [], q: "" };

/** Reviewing the photos in view, or the ones selected. */
export function useStartReviewCommands() {
  const { view, visible } = useViewAssets();
  const search = useBrowseSearch();
  const savedViews = useSavedViews();
  const { many, targets } = useEditTargets();
  const names = useFilterNames();
  const reviewOf = useReviewOf();

  const saved = view?.kind === "saved" ? savedViews.find(({ id }) => id === view.viewId) : undefined;
  // A saved view's name already says what narrows it.
  const { quick, filter, q } = saved && sameNarrowing(saved, narrowingOf(search)) ? NOT_NARROWED : search;

  const title =
    view === null || view.kind === "deleted"
      ? null
      : view.kind === "collection"
        ? (names.get(view.collectionId) ?? "Collection")
        : view.kind === "saved"
          ? (saved?.name ?? "View")
          : TITLES[view.kind];
  const narrowedBy = [
    ...(quick ? [QUICK_FILTERS[quick].label] : []),
    ...filter.map((condition) => {
      const { value } = conditionLabel(condition, names);
      return condition.not ? `not ${value}` : value;
    }),
    ...(q.trim() ? [`"${q.trim()}"`] : []),
  ];

  const inView = reviewOf(title === null ? [] : visible, {
    name: [title, ...narrowedBy].join(", "),
    startedFrom: title ?? "",
  });
  const selection = reviewOf(many ? targets : [], {
    name: `${pluralize(targets.length, "photo")} from ${title}`,
    startedFrom: "a selection",
  });

  return {
    /** Named for a button beside the photos; the menu says which they are. */
    inView,
    inViewNamed: {
      ...inView,
      label: `${inView.label}: ${title}, ${pluralize(visible.length, "photo")}`,
    },
    selection: { ...selection, label: `Review these ${targets.length.toLocaleString()}` },
  } satisfies Record<string, Command>;
}
