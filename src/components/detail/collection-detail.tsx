import { AutosaveField } from "@/components/autosave-field";
import { DetailHeading } from "@/components/detail/detail-heading";
import { FieldRow } from "@/components/field-row";
import { OptionSelect } from "@/components/option-select";
import { cn } from "@/lib/utils";
import { COLLECTION_KINDS, useSaveCollection, type Collection } from "@/lib/api/collections";
import { INLINE_CONTROL } from "@/lib/field-styles";
import { PARTIAL_DATE_HINT } from "@/lib/format";

const KIND_OPTIONS = COLLECTION_KINDS.map((kind) => ({ value: kind, label: kind }));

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
        <OptionSelect
          value={collection.kind}
          options={KIND_OPTIONS}
          onValueChange={(kind) => save({ kind })}
          className={cn(INLINE_CONTROL, "capitalize")}
        />
      </FieldRow>
      <AutosaveField
        label="From"
        mono
        value={collection.from}
        placeholder={PARTIAL_DATE_HINT}
        onSave={(from) => save({ from })}
      />
      <AutosaveField
        label="to"
        mono
        value={collection.to}
        placeholder="optional"
        onSave={(to) => save({ to })}
      />
      <AutosaveField label="Place" value={collection.place} onSave={(place) => save({ place })} />
      <p className="text-[11px] text-muted-foreground">Select photos anywhere and press C to add them.</p>
    </>
  );
}
