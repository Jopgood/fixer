import { DetailFacts } from "@/components/detail/detail-facts";
import { DetailHeading } from "@/components/detail/detail-heading";
import { PhotoFields } from "@/components/detail/photo-fields";
import { PhotoPreview } from "@/components/detail/photo-preview";
import type { Asset } from "@/lib/api/assets";
import { formatDate } from "@/lib/format";

/** A digital photo: its facts come from EXIF and aren't edited here. */
export function DigitalDetail({ asset }: { asset: Asset }) {
  const shot = asset.capturedAt
    ? `${formatDate(asset.capturedAt)} ${asset.capturedAt.slice(11, 16)}`
    : "Unknown";

  return (
    <>
      <PhotoPreview asset={asset} />
      <DetailHeading aside={asset.width ? `${asset.width} × ${asset.height}` : undefined}>
        <span className="font-mono text-xs">{asset.originalFilename}</span>
      </DetailHeading>
      <PhotoFields asset={asset} />
      <DetailFacts
        facts={[
          { label: "Shot", value: shot, source: "EXIF" },
          { label: "Camera", value: asset.camera },
          { label: "Lens", value: asset.lens },
        ]}
      />
    </>
  );
}
