import { AutosaveField } from "@/components/autosave-field";
import { DateField } from "@/components/date-field";
import { DetailHeading } from "@/components/detail/detail-heading";
import { FieldRow } from "@/components/field-row";
import { OptionSelect } from "@/components/option-select";
import { useKit, useSaveKit } from "@/lib/api/kit";
import { useUpdateRoll, type RollWithCount } from "@/lib/api/rolls";
import { INLINE_CONTROL } from "@/lib/field-styles";
import { parseIso, PUSH_STEPS, pushLabel } from "@/lib/film";
import { pluralize } from "@/lib/format";
import { KIT_LISTS, rememberInKit, stockName, type KitField } from "@/lib/kit";
import { reported } from "@/lib/query-client";

const PUSH_OPTIONS = PUSH_STEPS.map((stops) => ({ value: String(stops), label: pushLabel(stops) }));

/**
 * Everything about a roll, set once for all its frames. Stock, camera and
 * lens offer the kit, and anything new typed here joins the kit.
 */
export function RollDetail({ roll }: { roll: RollWithCount }) {
  const kit = useKit();
  const saveKit = useSaveKit();
  const updateRoll = useUpdateRoll();

  const saveDate = (patch: Partial<RollWithCount>) => updateRoll.mutateAsync({ ...roll, ...patch });
  const save = (patch: Partial<RollWithCount>) => void saveDate(patch).catch(reported);

  const pickFromKit = (field: KitField) => (value: string) => {
    const patch: Partial<RollWithCount> = { [field]: value };
    // A known stock brings its box speed, unless the roll was rated already.
    const stock = field === "stock" ? kit.stocks.find((s) => stockName(s) === value) : undefined;
    if (stock?.iso && roll.iso == null) patch.iso = stock.iso;
    save(patch);
    const grown = rememberInKit(kit, field, value);
    if (grown) saveKit.mutate(grown);
  };

  return (
    <>
      <DetailHeading aside={pluralize(roll.count, "frame")}>Roll</DetailHeading>
      <AutosaveField
        label="Name"
        mono
        grow
        value={roll.name}
        focusTarget="roll-name"
        onSave={(name) => save({ name: name || roll.name })}
      />
      <AutosaveField
        label="Film stock"
        list={KIT_LISTS.stocks}
        value={roll.stock}
        placeholder="Kodak Portra 400"
        onSave={pickFromKit("stock")}
      />
      <AutosaveField
        label="Format"
        list={KIT_LISTS.formats}
        value={roll.format}
        placeholder="35mm"
        onSave={(format) => save({ format })}
      />
      <AutosaveField
        label="Rated ISO"
        mono
        value={roll.iso?.toString() ?? ""}
        placeholder="400"
        onSave={(value) => save({ iso: parseIso(value) })}
      />
      <FieldRow label="Push / pull">
        <OptionSelect
          value={String(roll.push)}
          options={PUSH_OPTIONS}
          onValueChange={(value) => save({ push: Number(value) })}
          className={INLINE_CONTROL}
        />
      </FieldRow>
      <AutosaveField
        label="Camera"
        list={KIT_LISTS.cameras}
        value={roll.camera}
        onSave={pickFromKit("camera")}
      />
      <AutosaveField label="Lens" list={KIT_LISTS.lenses} value={roll.lens} onSave={pickFromKit("lens")} />
      <DateField label="Shot from" value={roll.shotFrom} onSave={(shotFrom) => saveDate({ shotFrom })} />
      <DateField
        label="to"
        value={roll.shotTo}
        placeholder="optional"
        notBefore={roll.shotFrom}
        onSave={(shotTo) => saveDate({ shotTo })}
      />
      <AutosaveField label="Lab" grow value={roll.lab} onSave={(lab) => save({ lab })} />
      <DateField
        label="Developed"
        value={roll.developed}
        near={roll.shotTo || roll.shotFrom}
        onSave={(developed) => saveDate({ developed })}
      />
      <DateField
        label="Scanned"
        value={roll.scanned}
        near={roll.developed || roll.shotTo || roll.shotFrom}
        onSave={(scanned) => saveDate({ scanned })}
      />
      <AutosaveField label="Notes" multiline value={roll.notes} onSave={(notes) => save({ notes })} />
    </>
  );
}
