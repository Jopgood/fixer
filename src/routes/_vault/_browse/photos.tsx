import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";

import { PhotoBrowser } from "@/components/browser/photo-browser";
import { LIBRARY_QUICK_FILTERS } from "@/lib/quick-filters";
import { uiStore } from "@/stores/ui-store";

export const Route = createFileRoute("/_vault/_browse/photos")({
  staticData: { view: "all" },
  component: AllPhotos,
});

function AllPhotos() {
  const search = Route.useSearch();
  useEffect(() => uiStore.actions.rememberAllPhotos(search), [search]);

  return (
    <PhotoBrowser
      crumbs={{ section: "Library", page: "All photos" }}
      quickFilters={LIBRARY_QUICK_FILTERS}
      empty={{ title: "No photos yet", description: "Import a folder to start." }}
    />
  );
}
