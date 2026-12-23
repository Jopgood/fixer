import { useRef, useState } from "react";

import { TagMenu } from "@/components/menu/tag-menu";
import { RemovableBadge } from "@/components/removable-badge";
import { Input } from "@/components/ui/input";
import { useAllTags } from "@/hooks/use-all-tags";
import { useFocusRequest } from "@/hooks/use-focus-request";
import { tagLeaf } from "@/lib/tags";

const ALL_TAGS_LIST = "all-tags";

/**
 * A photo's tags as chips, and a field to add one (T puts the cursor here).
 * Nested tags show their last part; the full path is in the tooltip.
 */
export function TagEditor({
  tags,
  onAdd,
  onRemove,
}: {
  tags: string[];
  onAdd: (tag: string) => void;
  onRemove: (tag: string) => void;
}) {
  const allTags = useAllTags();
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  useFocusRequest("tag", inputRef);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {tags.map((tag) => (
        <RemovableBadge
          key={tag}
          title={tag}
          removeLabel={`Remove ${tag}`}
          onRemove={() => onRemove(tag)}
          menu={<TagMenu tag={tag} onRemove={() => onRemove(tag)} />}
        >
          {tagLeaf(tag)}
        </RemovableBadge>
      ))}
      <datalist id={ALL_TAGS_LIST}>
        {allTags.map((tag) => (
          <option key={tag} value={tag} />
        ))}
      </datalist>
      <Input
        ref={inputRef}
        list={ALL_TAGS_LIST}
        placeholder="+ Tag"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && draft.trim()) {
            onAdd(draft);
            setDraft("");
          }
          if (e.key === "Escape") {
            setDraft("");
            e.currentTarget.blur();
          }
        }}
        className="h-[22px] w-20 rounded-full border-dashed py-0 shadow-none focus-visible:w-40 focus-visible:border-solid focus-visible:border-primary focus-visible:ring-0"
      />
    </div>
  );
}
