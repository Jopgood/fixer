import { CalendarIcon } from "lucide-react";

import { InfoChip } from "@/components/browser/info-chip";
import type { Collection } from "@/lib/api/collections";
import { formatDateRange } from "@/lib/format";

/** A collection's dates, place and kind, under its title. Nothing if it has neither. */
export function CollectionChips({ collection }: { collection: Collection }) {
  if (!collection.from && !collection.place) return null;

  return (
    <div className="flex flex-wrap gap-1.5">
      {collection.from && (
        <InfoChip>
          <CalendarIcon />
          {formatDateRange(collection.from, collection.to)}
        </InfoChip>
      )}
      {collection.place && <InfoChip>{collection.place}</InfoChip>}
      <InfoChip className="text-muted-foreground capitalize">{collection.kind}</InfoChip>
    </div>
  );
}
