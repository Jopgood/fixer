import type { LucideIcon } from "lucide-react";
import { ImagesIcon, ListFilterIcon, Loader2Icon, XIcon } from "lucide-react";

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
import { useLoadingLibrary } from "@/hooks/use-loading-library";
import { useViewAssets } from "@/hooks/use-view-assets";
import { pluralize } from "@/lib/format";

export type GridEmptyProps = { Icon?: LucideIcon; title?: string; description?: string };

/**
 * The view's own words when it holds nothing; a way back when filters hid it all. Until a
 * newly opened vault's first photo is read, it says so instead.
 */
export function GridEmpty({ Icon = ImagesIcon, title = "No photos here", description }: GridEmptyProps) {
  const { view, inView } = useViewAssets();
  const { clear } = useFilters();
  const loading = useLoadingLibrary();
  const filteredOut = view?.kind !== "saved" && inView.length > 0;
  const MediaIcon = filteredOut ? ListFilterIcon : Icon;

  if (loading) {
    return (
      <Empty role="status">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Loader2Icon className="animate-spin motion-reduce:animate-none" />
          </EmptyMedia>
          <EmptyTitle>Loading photos</EmptyTitle>
          <EmptyDescription>
            Photos that aren't on this Mac yet have to download first, which can take a while.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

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
