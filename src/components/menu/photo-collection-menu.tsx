import { MenuCommands } from "@/components/menu/menu-commands";
import { useGoToCommands } from "@/hooks/use-go-to-commands";
import { useCurrentView } from "@/hooks/use-current-view";
import { useCollections } from "@/lib/api/collections";

/** For a collection a photo is in, on the photo's own panel. */
export function PhotoCollectionMenu({ id, onRemove }: { id: string; onRemove: () => void }) {
  const collection = useCollections().find((c) => c.id === id);
  const view = useCurrentView();
  const goTo = useGoToCommands();
  const isOpen = view?.kind === "collection" && view.collectionId === id;

  return (
    <MenuCommands
      sections={[
        collection && !isOpen ? [{ ...goTo.collection(collection), label: `Go to ${collection.name}` }] : [],
        [{ label: "Remove from collection", run: onRemove }],
      ]}
    />
  );
}
