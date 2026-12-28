import { AutosaveField } from "@/components/autosave-field";
import { FieldRow } from "@/components/field-row";
import { PhotoCollectionMenu } from "@/components/menu/photo-collection-menu";
import { RemovableBadge } from "@/components/removable-badge";
import { TagEditor } from "@/components/detail/tag-editor";
import { Rating } from "@/components/ui/rating";
import { useSelectionActions } from "@/hooks/use-selection-actions";
import type { Asset } from "@/lib/api/assets";
import { useCollections } from "@/lib/api/collections";
import { isPlace, placeOf } from "@/lib/tags";

/**
 * Stars, tags, place and collections. Edits go to the whole selection; with
 * several photos, pass only what they share.
 */
export function PhotoFields({
  rating,
  tags,
  collections: inCollections,
  showPlace = true,
}: Pick<Asset, "rating" | "tags" | "collections"> & { showPlace?: boolean }) {
  const { edit } = useSelectionActions();
  const collections = useCollections();
  const collectionName = (id: string) => collections.find((c) => c.id === id)?.name ?? "Unknown";
  const removeFrom = (id: string) => edit({ kind: "removeFromCollection", value: id });

  return (
    <>
      <FieldRow label="Rating">
        <Rating
          aria-label="Rating"
          value={rating}
          onValueChange={(value) => edit({ kind: "rating", value })}
        />
      </FieldRow>
      <FieldRow label="Tags">
        <TagEditor
          tags={tags.filter((tag) => !isPlace(tag))}
          onAdd={(tag) => edit({ kind: "addTags", value: [tag] })}
          onRemove={(tag) => edit({ kind: "removeTags", value: [tag] })}
        />
      </FieldRow>
      {showPlace && (
        <AutosaveField
          label="Place"
          grow
          value={placeOf(tags)}
          placeholder="Where it was taken"
          focusTarget="place"
          onSave={(value) => edit({ kind: "place", value })}
        />
      )}
      {inCollections.length > 0 && (
        <FieldRow label="Collections">
          <div className="flex flex-wrap gap-1.5">
            {inCollections.map((id) => (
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
