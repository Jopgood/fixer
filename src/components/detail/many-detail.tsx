import { CopyIntoVaultButton } from "@/components/detail/copy-into-vault-button";
import { DetailHeading } from "@/components/detail/detail-heading";
import { PhotoFacts } from "@/components/detail/photo-facts";
import { PhotoFields } from "@/components/detail/photo-fields";
import { StartReviewButton } from "@/components/review/start-review-button";
import { Separator } from "@/components/ui/separator";
import { useStartReviewCommands } from "@/hooks/use-start-review-commands";
import type { Asset } from "@/lib/api/assets";
import { pluralize } from "@/lib/format";

/** Values every one of `assets` has. */
function shared(assets: Asset[], values: (asset: Asset) => string[]) {
  const [first, ...rest] = assets;
  return first ? values(first).filter((v) => rest.every((asset) => values(asset).includes(v))) : [];
}

/** Several photos picked together: shows what they share; edits apply to all. */
export function ManyDetail({ assets }: { assets: Asset[] }) {
  const [first] = assets;
  const { selection } = useStartReviewCommands();
  if (!first) return null;

  return (
    <>
      <DetailHeading>{pluralize(assets.length, "photo")}</DetailHeading>
      <StartReviewButton command={selection} className="self-start" />
      <CopyIntoVaultButton className="self-start" />
      <PhotoFields
        rating={assets.every((asset) => asset.rating === first.rating) ? first.rating : 0}
        tags={shared(assets, (asset) => asset.tags)}
        collections={shared(assets, (asset) => asset.collections)}
      />
      <Separator />
      <PhotoFacts assets={assets} />
      <p className="text-[11px] text-muted-foreground">
        Changes here apply to every selected photo. Esc clears the selection.
      </p>
    </>
  );
}
