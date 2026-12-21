import type { LucideIcon } from "lucide-react";
import { ImagesIcon, ListFilterIcon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { useFilters } from "@/hooks/use-filters";
import { useViewAssets } from "@/hooks/use-view-assets";
import { pluralize } from "@/lib/format";

export type GridEmptyProps = { Icon?: LucideIcon; title?: string; description?: string };

/** The view's own words when it holds nothing; a way back when filters hid it all. */
export function GridEmpty({ Icon = ImagesIcon, title = "No photos here", description }: GridEmptyProps) {
  const { inView } = useViewAssets();
  const { clear } = useFilters();
  const filteredOut = inView.length > 0;
  const MediaIcon = filteredOut ? ListFilterIcon : Icon;

  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <MediaIcon />
        </EmptyMedia>
        <EmptyTitle>{filteredOut ? "No photos match the filters" : title}</EmptyTitle>
        {!filteredOut && description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
      {filteredOut && (
        <EmptyContent>
          <div className="flex w-full items-center justify-between gap-4 rounded-md border py-2 pr-2 pl-4">
            <span className="text-muted-foreground">
              <span className="font-medium text-foreground">{pluralize(inView.length, "photo")}</span> hidden
              by filters
            </span>
            <Button variant="ghost" size="sm" onClick={clear}>
              Clear filters
              <XIcon className="size-3" />
            </Button>
          </div>
        </EmptyContent>
      )}
    </Empty>
  );
}
