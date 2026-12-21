import { AutosaveField } from "@/components/autosave-field";
import { DateField } from "@/components/date-field";
import { DetailFacts } from "@/components/detail/detail-facts";
import { DetailHeading } from "@/components/detail/detail-heading";
import { InheritedHint } from "@/components/detail/inherited-hint";
import { PhotoFields } from "@/components/detail/photo-fields";
import { PhotoPreview } from "@/components/detail/photo-preview";
import { useRollsById } from "@/hooks/use-rolls-by-id";
import type { Asset } from "@/lib/api/assets";
import { useUpdateFrame } from "@/lib/api/rolls";
import { formatDateRange } from "@/lib/format";
import { KIT_LISTS } from "@/lib/kit";
import { reported } from "@/lib/query-client";

type FrameOwn = { shotDate: string | null; camera: string | null; lens: string | null };

/**
 * A film frame. Shot date, camera and lens come from its roll unless the
 * frame says otherwise; stock and format always come from the roll.
 */
export function FrameDetail({ asset }: { asset: Asset }) {
  const rollsById = useRollsById();
  const roll = asset.rollId ? rollsById.get(asset.rollId) : undefined;
  const updateFrame = useUpdateFrame();

  const own: FrameOwn = { shotDate: asset.setShotDate, camera: asset.setCamera, lens: asset.setLens };
  // The backend takes all three at once; empty means "use the roll's".
  const saveDate = (patch: Partial<FrameOwn>) => {
    const next = { ...own, ...patch };
    return updateFrame.mutateAsync({
      id: asset.id,
      shotDate: next.shotDate ?? "",
      camera: next.camera ?? "",
      lens: next.lens ?? "",
    });
  };
  const save = (patch: Partial<FrameOwn>) => void saveDate(patch).catch(reported);

  return (
    <>
      <PhotoPreview asset={asset} />
      <DetailHeading aside={<span className="font-mono">{asset.originalFilename}</span>}>
        Frame {asset.frameNo ?? "?"}
        {roll && <span className="text-muted-foreground"> of {roll.count}</span>}
      </DetailHeading>
      <PhotoFields asset={asset} />
      <DateField
        label="Shot"
        allowTime
        value={own.shotDate ?? ""}
        inherited={roll?.shotFrom ? formatDateRange(roll.shotFrom, roll.shotTo) : undefined}
        near={roll?.shotFrom}
        hint={<InheritedHint own={!!own.shotDate} onClear={() => save({ shotDate: null })} />}
        onSave={(shotDate) => saveDate({ shotDate })}
      />
      <AutosaveField
        label="Camera"
        list={KIT_LISTS.cameras}
        value={own.camera ?? ""}
        placeholder={roll?.camera}
        hint={<InheritedHint own={!!own.camera} onClear={() => save({ camera: null })} />}
        onSave={(camera) => save({ camera })}
      />
      <AutosaveField
        label="Lens"
        list={KIT_LISTS.lenses}
        value={own.lens ?? ""}
        placeholder={roll?.lens}
        hint={<InheritedHint own={!!own.lens} onClear={() => save({ lens: null })} />}
        onSave={(lens) => save({ lens })}
      />
      <DetailFacts
        facts={[
          { label: "Film stock", value: roll?.stock, source: "from roll" },
          { label: "Format", value: roll?.format, source: "from roll" },
          { label: "Roll", value: roll?.name, mono: true },
        ]}
      />
    </>
  );
}
