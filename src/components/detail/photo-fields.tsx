import { AutosaveField } from "@/components/autosave-field";
import { FieldRow } from "@/components/field-row";
import { PhotoCollectionMenu } from "@/components/menu/photo-collection-menu";
import { RemovableBadge } from "@/components/removable-badge";
import { SuggestionsCard } from "@/components/detail/suggestions-card";
import { TagEditor } from "@/components/detail/tag-editor";
import { Rating } from "@/components/ui/rating";
import { useSelectionActions } from "@/hooks/use-selection-actions";
import type { Asset } from "@/lib/api/assets";
import { useCollections } from "@/lib/api/collections";
import { isPlace, placeOf } from "@/lib/tags";

/**
 * Name, caption, place, stars, tags and collections: the same for film and digital.
 * Edits go to the whole selection. With several photos (`many`), `asset`
 * holds only what they share, and the per-photo fields are left out.
 */
export function PhotoFields({ asset, many = false }: { asset: Asset; many?: boolean }) {
  const { edit } = useSelectionActions();
  const collections = useCollections();
  const collectionName = (id: string) => collections.find((c) => c.id === id)?.name ?? "Unknown";
  const removeFrom = (id: string) => edit({ kind: "removeFromCollection", value: id });

  return (
    <>
      {!many && (
        <>
          <SuggestionsCard asset={asset} />
          <AutosaveField
            label="Name"
            grow
            value={asset.title ?? ""}
            placeholder={asset.originalFilename}
            focusTarget="title"
            onSave={(value) => edit({ kind: "title", value })}
          />
          <AutosaveField
            label="Caption"
            value={asset.caption ?? ""}
            placeholder="What's in the frame"
            multiline
            onSave={(value) => edit({ kind: "caption", value })}
          />
        </>
      )}
      <AutosaveField
        label="Place"
        grow
        value={placeOf(asset.tags)}
        placeholder="Where it was taken"
        onSave={(value) => edit({ kind: "place", value })}
      />
      <FieldRow label="Rating">
        <Rating
          aria-label="Rating"
          value={asset.rating}
          onValueChange={(value) => edit({ kind: "rating", value })}
        />
      </FieldRow>
      <FieldRow label="Tags">
        <TagEditor
          tags={asset.tags.filter((tag) => !isPlace(tag))}
          onAdd={(tag) => edit({ kind: "addTags", value: [tag] })}
          onRemove={(tag) => edit({ kind: "removeTags", value: [tag] })}
        />
      </FieldRow>
      {asset.collections.length > 0 && (
        <FieldRow label="Collections">
          <div className="flex flex-wrap gap-1.5">
            {asset.collections.map((id) => (
              <RemovableBadge
                key={id}
                removeLabel="Remove from collection"
                onRemove={() => removeFrom(id)}
                menu={<PhotoCollectionMenu id={id} onRemove={() => removeFrom(id)} />}
              >
                {collectionName(id)}
              </RemovableBadge>
            ))}
          </div>
        </FieldRow>
      )}
    </>
  );
}
