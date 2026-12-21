import { createFileRoute } from "@tanstack/react-router";

import { PhotoBrowser } from "@/components/browser/photo-browser";

export const Route = createFileRoute("/_vault/_browse/favourites")({
  staticData: { view: "favourites" },
  component: Favourites,
});

function Favourites() {
  return (
    <PhotoBrowser
      crumbs={{ section: "Library", page: "Favourites" }}
      quickFilters={["film", "digital", "untagged"]}
      empty={{ title: "No favourites yet" }}
    />
  );
}
