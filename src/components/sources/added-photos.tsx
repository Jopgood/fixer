import { StartReviewButton } from "@/components/review/start-review-button";
import { ThumbRows } from "@/components/sources/thumb-rows";
import { useReviewOf } from "@/hooks/use-review-of";
import type { Asset } from "@/lib/api/assets";
import { displayName, pluralize } from "@/lib/format";
import { fileSrc } from "@/lib/tauri";

type AddedPhotosProps = {
  title: string;
  /** What a review started from them is called. */
  reviewName: string;
  sourceName: string;
  assets: Asset[];
  columns: number;
};

/** Photos a source brought in together. */
export function AddedPhotos({ title, reviewName, sourceName, assets, columns }: AddedPhotosProps) {
  const reviewOf = useReviewOf();
  const review = reviewOf(assets, {
    name: reviewName,
    startedFrom: sourceName,
  });

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-2.5">
        <h2 className="font-semibold">{title}</h2>
        <span className="text-muted-foreground">{pluralize(assets.length, "photo")}</span>
        <StartReviewButton command={review} className="ml-auto" />
      </div>
      <ThumbRows items={assets} columns={columns} rows={2}>
        {(asset) => (
          <div
            key={asset.id}
            title={displayName(asset)}
            className="aspect-[3/2] overflow-hidden rounded bg-muted"
          >
            {asset.thumb && (
              <img
                src={fileSrc(asset.thumb)}
                alt={displayName(asset)}
                loading="lazy"
                decoding="async"
                draggable={false}
                className="block size-full object-cover"
              />
            )}
          </div>
        )}
      </ThumbRows>
    </section>
  );
}
