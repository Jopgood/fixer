import { createFileRoute, Navigate } from "@tanstack/react-router";

import { ListFilterIcon } from "lucide-react";

import { PhotoBrowser } from "@/components/browser/photo-browser";
import { SavedViewMenu } from "@/components/menu/saved-view-menu";
import { useSavedViews } from "@/lib/api/saved-views";
import { LIBRARY_QUICK_FILTERS } from "@/lib/quick-filters";
import { uiStore } from "@/stores/ui-store";

export const Route = createFileRoute("/_vault/_browse/views/$viewId")({
  staticData: { view: "saved" },
  component: SavedViewPage,
});

/** Links here carry the view's filters in the URL, where an edit can change them before it is saved. */
function SavedViewPage() {
  const { viewId } = Route.useParams();
  const view = useSavedViews().find(({ id }) => id === viewId);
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
