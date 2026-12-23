import { MenuCommands } from "@/components/menu/menu-commands";
import { useOpenNamed } from "@/hooks/use-open-named";
import type { Collection } from "@/lib/api/collections";

export function CollectionMenu({ collection }: { collection: Collection }) {
  const openNamed = useOpenNamed();

  return (
    <MenuCommands sections={[[{ label: "Rename…", run: () => void openNamed.collection(collection.id) }]]} />
  );
}
