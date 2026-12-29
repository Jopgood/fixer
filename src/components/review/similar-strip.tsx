import { Strip } from "@/components/review/strip";
import { StripFrame } from "@/components/review/strip-frame";
import { useSimilarGroups } from "@/hooks/use-similar-groups";
import { pluralize } from "@/lib/format";
import { selectionStore } from "@/stores/selection-store";

/** Every group still to decide, as a stack to go to. */
export function SimilarStrip() {
  const { groups, at } = useSimilarGroups();

  return (
    <Strip count={groups.length} at={at}>
      {(index) => {
        const group = groups[index];
        const first = group?.photos[0];
        if (!group || !first) return null;
        const { length } = group.photos;
        const count = pluralize(length, "photo");
        return (
          <StripFrame
            photo={first}
            label={`${group.alone ? "Nothing similar" : `Group ${(index + 1).toLocaleString()}`}, ${count}`}
            caption={group.alone ? `Others, ${length.toLocaleString()}` : count}
            current={index === at}
            stacked={length > 1}
            onClick={() => {
              if (index === at) return;
              selectionStore.actions.untickAll();
              selectionStore.actions.lookAt(first.id);
            }}
          />
        );
      }}
    </Strip>
  );
}
