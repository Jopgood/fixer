import { createFileRoute } from "@tanstack/react-router";

import { PhotoBrowser } from "@/components/browser/photo-browser";

export const Route = createFileRoute("/_vault/_browse/photos")({
  staticData: { view: "all" },
  component: AllPhotos,
});

function AllPhotos() {
  return (
    <PhotoBrowser
      crumbs={{ section: "Library", page: "All photos" }}
      quickFilters={["favourites", "untagged", "film", "digital"]}
      empty={{ title: "No photos yet", description: "Import a folder to start." }}
    />
  );
}
