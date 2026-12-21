import { AutosaveField } from "@/components/autosave-field";
import { DateField } from "@/components/date-field";
import { DetailHeading } from "@/components/detail/detail-heading";
import { FieldRow } from "@/components/field-row";
import { OptionSelect } from "@/components/option-select";
import { cn } from "@/lib/utils";
import { COLLECTION_KINDS, useSaveCollection, type Collection } from "@/lib/api/collections";
import { INLINE_CONTROL } from "@/lib/field-styles";
import { reported } from "@/lib/query-client";

const KIND_OPTIONS = COLLECTION_KINDS.map((kind) => ({ value: kind, label: kind }));

export function CollectionDetail({ collection }: { collection: Collection }) {
  const saveCollection = useSaveCollection();
  const saveDate = (patch: Partial<Collection>) => saveCollection.mutateAsync({ ...collection, ...patch });
  const save = (patch: Partial<Collection>) => void saveDate(patch).catch(reported);

  return (
    <>
      <DetailHeading>Collection</DetailHeading>
      <AutosaveField
        label="Name"
        grow
        value={collection.name}
        focusTarget="collection-name"
        onSave={(name) => save({ name: name || collection.name })}
      />
      <FieldRow label="Kind">
        <OptionSelect
          value={collection.kind}
          options={KIND_OPTIONS}
          onValueChange={(kind) => save({ kind })}
          className={cn(INLINE_CONTROL, "capitalize")}
        />
      </FieldRow>
      <DateField label="From" value={collection.from} onSave={(from) => saveDate({ from })} />
      <DateField
        label="to"
        value={collection.to}
        placeholder="optional"
        notBefore={collection.from}
        onSave={(to) => saveDate({ to })}
      />
      <p className="text-[11px] text-muted-foreground">Select photos anywhere and press C to add them.</p>
    </>
  );
}
