import { createFileRoute, Navigate } from "@tanstack/react-router";
import { ListFilterIcon } from "lucide-react";
import { useEffect } from "react";

import { PhotoBrowser } from "@/components/browser/photo-browser";
import { SavedViewMenu } from "@/components/menu/saved-view-menu";
import { useSavedViews } from "@/lib/api/saved-views";
import { LIBRARY_QUICK_FILTERS } from "@/lib/quick-filters";
import { narrowingOf, sameNarrowing, searchOf } from "@/lib/saved-views";
import { uiStore, useUi } from "@/stores/ui-store";

export const Route = createFileRoute("/_vault/_browse/views/$viewId")({
  staticData: { view: "saved" },
  component: SavedViewPage,
});

/**
 * The view's filters are in the URL, where an edit changes them before it is saved. With no edit
 * under way they follow the saved view, which another Mac can change, and which an old link can predate.
 */
function SavedViewPage() {
  const { viewId } = Route.useParams();
  const view = useSavedViews().find(({ id }) => id === viewId);
  const navigate = Route.useNavigate();
  const narrowing = narrowingOf(Route.useSearch());
  const editing = useUi((s) => s.viewDraft !== null);
  const outdated = view !== undefined && !editing && !sameNarrowing(view, narrowing);

  useEffect(() => {
    if (outdated) void navigate({ search: searchOf(view), replace: true });
  }, [outdated, view, navigate]);

  if (!view) return <Navigate to="/photos" search={uiStore.state.allPhotosSearch} replace />;

  return (
    <PhotoBrowser
      crumbs={{ section: "Views", page: view.name }}
      titleMenu={<SavedViewMenu view={view} />}
      quickFilters={LIBRARY_QUICK_FILTERS}
      empty={{ Icon: ListFilterIcon, title: "No photos match this view" }}
    />
  );
}
