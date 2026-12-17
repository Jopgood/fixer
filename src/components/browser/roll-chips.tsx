import { ApertureIcon, CalendarIcon, CameraIcon, DiscIcon, FilmIcon } from "lucide-react";

import { InfoChip } from "@/components/browser/info-chip";
import type { RollWithCount } from "@/lib/api/rolls";
import { formatDateRange } from "@/lib/format";

export function RollChips({ roll }: { roll: RollWithCount }) {
  const facts = [
    { key: "format", Icon: FilmIcon, value: roll.format },
    { key: "dates", Icon: CalendarIcon, value: roll.shotFrom && formatDateRange(roll.shotFrom, roll.shotTo) },
    { key: "camera", Icon: CameraIcon, value: roll.camera },
    { key: "lens", Icon: ApertureIcon, value: roll.lens },
  ];

  return (
    <div className="flex flex-wrap gap-1.5">
      <InfoChip>
        <DiscIcon className="text-primary" />
        {roll.stock || <span className="text-muted-foreground">No film stock</span>}
      </InfoChip>
      {facts.map(
        ({ key, Icon, value }) =>
          value && (
            <InfoChip key={key}>
              <Icon />
              {value}
            </InfoChip>
          ),
      )}
    </div>
  );
}
