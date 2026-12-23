import { MenuCommands } from "@/components/menu/menu-commands";
import { useFilters } from "@/hooks/use-filters";
import { tagLeaf } from "@/lib/tags";

export function TagMenu({ tag, onRemove }: { tag: string; onRemove: () => void }) {
  const filters = useFilters();

  return (
    <MenuCommands
      sections={[
        [{ label: `Filter by ${tagLeaf(tag)}`, run: () => filters.only("tag", tag) }],
        [{ label: "Remove tag", run: onRemove }],
      ]}
    />
  );
}
