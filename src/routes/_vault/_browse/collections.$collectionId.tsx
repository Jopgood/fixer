import { createFileRoute, Navigate } from "@tanstack/react-router";

import { CollectionChips } from "@/components/browser/collection-chips";
import { PhotoBrowser } from "@/components/browser/photo-browser";
import { CollectionDetail } from "@/components/detail/collection-detail";
import { CollectionMenu } from "@/components/menu/collection-menu";
import { useCollections } from "@/lib/api/collections";

export const Route = createFileRoute("/_vault/_browse/collections/$collectionId")({
  staticData: { view: "collection" },
  component: CollectionPage,
});

function CollectionPage() {
  const { collectionId } = Route.useParams();
  const collection = useCollections().find((c) => c.id === collectionId);
  if (!collection) return <Navigate to="/photos" />;

  return (
    <PhotoBrowser
      crumbs={{ section: "Collections", page: collection.name }}
      titleMenu={<CollectionMenu collection={collection} />}
      header={<CollectionChips collection={collection} />}
      quickFilters={["film", "digital", "favourites"]}
      empty={{
        title: "Nothing in this collection yet",
        description: "Select photos anywhere and press C to add them here.",
      }}
      idlePanel={<CollectionDetail key={collection.id} collection={collection} />}
    />
  );
}
