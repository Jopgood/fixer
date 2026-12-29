import { Strip } from "@/components/review/strip";
import { StripFrame } from "@/components/review/strip-frame";
import { useReview } from "@/hooks/use-review";
import type { Asset } from "@/lib/api/assets";
import { displayName } from "@/lib/format";
import { DECISION_LABELS } from "@/lib/review";
import { selectionStore } from "@/stores/selection-store";

/** The whole import in a row, with what was decided under each photo. */
export function Filmstrip({ photos, currentId }: { photos: Asset[]; currentId: number }) {
  const { latestDecision } = useReview();

  return (
    <Strip count={photos.length} at={photos.findIndex((photo) => photo.id === currentId)}>
      {(index) => {
        const photo = photos[index];
        if (!photo) return null;
        const decision = latestDecision(photo);
        const caption = DECISION_LABELS[decision];
        return (
          <StripFrame
            photo={photo}
            label={[displayName(photo), caption].filter(Boolean).join(", ")}
            caption={caption}
            current={photo.id === currentId}
            dimmed={decision === "removed"}
            onClick={() => selectionStore.actions.lookAt(photo.id)}
          />
        );
      }}
    </Strip>
  );
}
