import { MenuCommands } from "@/components/menu/menu-commands";
import { useSavedViewCommands } from "@/hooks/use-saved-view-commands";
import type { SavedView } from "@/lib/saved-views";

export function SavedViewMenu({ view }: { view: SavedView }) {
  const { open, edit, of } = useSavedViewCommands();
  const { rename, delete: remove } = of(view);

  return <MenuCommands sections={[open?.id === view.id ? [edit, rename] : [rename], [remove]]} />;
}
