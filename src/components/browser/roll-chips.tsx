import { ApertureIcon, CalendarIcon, CameraIcon, DiscIcon, FilmIcon } from "lucide-react";

import { InfoChip } from "@/components/browser/info-chip";
import type { RollWithCount } from "@/lib/api/rolls";
import { formatDateRange } from "@/lib/format";

/** A roll's stock, format, dates, camera and lens, under its title. */
export function RollChips({ roll }: { roll: RollWithCount }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <InfoChip>
        <DiscIcon className="text-primary" />
        {roll.stock || <span className="text-muted-foreground">No film stock</span>}
      </InfoChip>
      {roll.format && (
        <InfoChip>
          <FilmIcon />
          {roll.format}
        </InfoChip>
      )}
      {roll.shotFrom && (
        <InfoChip>
          <CalendarIcon />
          {formatDateRange(roll.shotFrom, roll.shotTo)}
        </InfoChip>
      )}
      {roll.camera && (
        <InfoChip>
          <CameraIcon />
          {roll.camera}
        </InfoChip>
      )}
      {roll.lens && (
        <InfoChip>
          <ApertureIcon />
          {roll.lens}
        </InfoChip>
      )}
    </div>
  );
}
