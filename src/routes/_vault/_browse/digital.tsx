import { createFileRoute } from "@tanstack/react-router";

import { PhotoBrowser } from "@/components/browser/photo-browser";

export const Route = createFileRoute("/_vault/_browse/digital")({
  staticData: { view: "digital" },
  component: Digital,
});

function Digital() {
  return (
    <PhotoBrowser
      crumbs={{ section: "Library", page: "Digital" }}
      quickFilters={["favourites", "untagged", "top-rated"]}
    />
  );
}
