import { MenuCommands } from "@/components/menu/menu-commands";
import { useOpenCollection } from "@/hooks/use-open-collection";
import type { Collection } from "@/lib/api/collections";

export function CollectionMenu({ collection }: { collection: Collection }) {
  const openCollection = useOpenCollection();

  return <MenuCommands sections={[[{ label: "Rename…", run: () => void openCollection(collection.id) }]]} />;
}
