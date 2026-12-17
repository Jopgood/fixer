import { createFileRoute } from "@tanstack/react-router";

import { PhotoBrowser } from "@/components/browser/photo-browser";
import { useAssets } from "@/lib/api/assets";

export const Route = createFileRoute("/_vault/_browse/photos")({
  staticData: { view: "all" },
  component: AllPhotos,
});

function AllPhotos() {
  const empty = useAssets().length === 0;
  return (
    <PhotoBrowser
      crumbs={{ section: "Library", page: "All photos" }}
      title="All photos"
      emptyMessage={empty ? "No photos yet. Import a folder to start." : "Nothing here."}
    />
  );
}
