import { ThumbRows } from "@/components/sources/thumb-rows";
import type { Asset } from "@/lib/api/assets";
import { displayName, formatDay, pluralize } from "@/lib/format";
import { fileSrc } from "@/lib/tauri";

/** The photos one sync brought in. */
export function AddedPhotos({ at, assets, columns }: { at: string; assets: Asset[]; columns: number }) {
  const day = formatDay(at);

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline gap-2.5">
        <h2 className="font-semibold">
          Added {day === "Today" || day === "Yesterday" ? day.toLowerCase() : day}
        </h2>
        <span className="text-muted-foreground">{pluralize(assets.length, "photo")}</span>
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
