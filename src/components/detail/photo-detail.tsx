import { useState } from "react";

import { AutosaveField } from "@/components/autosave-field";
import { AddDetailMenu } from "@/components/detail/add-detail-menu";
import { DetailHeading } from "@/components/detail/detail-heading";
import { OriginalStatus } from "@/components/detail/original-status";
import { FileFacts } from "@/components/detail/file-facts";
import { PhotoFacts } from "@/components/detail/photo-facts";
import { PhotoFields } from "@/components/detail/photo-fields";
import { PhotoPreview } from "@/components/detail/photo-preview";
import { SuggestionsCard } from "@/components/detail/suggestions-card";
import { Separator } from "@/components/ui/separator";
import { useSelectionActions } from "@/hooks/use-selection-actions";
import type { Asset } from "@/lib/api/assets";
import { DETAIL_FIELDS, hasDetail, type DetailField } from "@/lib/detail-fields";
import { uiStore } from "@/stores/ui-store";

/** One photo. Fields it has no value for are left out until added. */
export function PhotoDetail({ asset }: { asset: Asset }) {
  const { edit } = useSelectionActions();
  const [added, setAdded] = useState<readonly DetailField[]>([]);

  const isShown = (field: DetailField) => added.includes(field) || hasDetail(asset, field);
  const add = (field: DetailField) => {
    if (field === "collections") return uiStore.actions.openCommandMenu("add to ");
    setAdded((fields) => [...fields, field]);
    uiStore.actions.requestFocus(field);
  };

  return (
    <>
      <PhotoPreview asset={asset} />
      <DetailHeading aside={asset.width ? `${asset.width} × ${asset.height}` : undefined}>
        <span className="font-mono text-xs">{asset.originalFilename}</span>
      </DetailHeading>
      <OriginalStatus asset={asset} />
      <SuggestionsCard asset={asset} />
      <AutosaveField
        label="Name"
        grow
        value={asset.title ?? ""}
        placeholder={asset.originalFilename}
        focusTarget="title"
        onSave={(value) => edit({ kind: "title", value })}
      />
      {isShown("caption") && (
        <AutosaveField
          label="Caption"
          value={asset.caption ?? ""}
          placeholder="What's in the photo"
          multiline
          focusTarget="caption"
          onSave={(value) => edit({ kind: "caption", value })}
        />
      )}
      <PhotoFields
        rating={asset.rating}
        tags={asset.tags}
        collections={asset.collections}
        showPlace={isShown("place")}
      />
      <Separator />
      <PhotoFacts assets={[asset]} isShown={isShown} />
      <AddDetailMenu fields={DETAIL_FIELDS.filter((field) => !isShown(field))} onAdd={add} />
      <Separator />
      <FileFacts asset={asset} />
    </>
  );
}
