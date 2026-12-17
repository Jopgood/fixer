import { createFileRoute, Navigate } from "@tanstack/react-router";

import { CollectionChips } from "@/components/browser/collection-chips";
import { PhotoBrowser } from "@/components/browser/photo-browser";
import { CollectionDetail } from "@/components/detail/collection-detail";
import { useViewAssets } from "@/hooks/use-view-assets";
import { useCollections } from "@/lib/api/collections";

export const Route = createFileRoute("/_vault/_browse/collections/$collectionId")({
  staticData: { view: "collection" },
  component: CollectionPage,
});

function CollectionPage() {
  const { collectionId } = Route.useParams();
  const collection = useCollections().find((c) => c.id === collectionId);
  const { inView } = useViewAssets();
  if (!collection) return <Navigate to="/photos" />;

  return (
    <PhotoBrowser
      crumbs={{ section: "Collections", page: collection.name }}
      title={collection.name}
      header={<CollectionChips collection={collection} />}
      emptyMessage={
        inView.length ? "Nothing here." : "Empty. Select photos anywhere and press C to add them here."
      }
      idlePanel={<CollectionDetail collection={collection} />}
    />
  );
}
