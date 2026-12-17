import { AutosaveField } from "@/components/autosave-field";
import { DetailHeading } from "@/components/detail/detail-heading";
import { FieldRow } from "@/components/field-row";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { COLLECTION_KINDS, useSaveCollection, type Collection } from "@/lib/api/collections";
import { PARTIAL_DATE_HINT } from "@/lib/format";

const capitalise = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** A collection's name, kind, dates and place. */
export function CollectionDetail({ collection }: { collection: Collection }) {
  const saveCollection = useSaveCollection();
  const save = (patch: Partial<Collection>) => saveCollection.mutate({ ...collection, ...patch });

  return (
    <>
      <DetailHeading>Collection</DetailHeading>
      <AutosaveField
        label="Name"
        value={collection.name}
        focusTarget="collection-name"
        onSave={(name) => save({ name: name || collection.name })}
      />
      <FieldRow label="Kind">
        <Select value={collection.kind} onValueChange={(kind) => save({ kind })}>
          <SelectTrigger size="sm" className="-ml-2 w-[calc(100%+0.5rem)] border-transparent bg-transparent shadow-none hover:border-input dark:bg-transparent">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {COLLECTION_KINDS.map((kind) => (
              <SelectItem key={kind} value={kind}>
                {capitalise(kind)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FieldRow>
      <AutosaveField label="From" mono value={collection.from} placeholder={PARTIAL_DATE_HINT} onSave={(from) => save({ from })} />
      <AutosaveField label="to" mono value={collection.to} placeholder="optional" onSave={(to) => save({ to })} />
      <AutosaveField label="Place" value={collection.place} onSave={(place) => save({ place })} />
      <p className="text-[11px] text-muted-foreground">Select photos anywhere and press C to add them.</p>
    </>
  );
}
