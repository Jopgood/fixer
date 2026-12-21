import { ListFilterIcon } from "lucide-react";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { SearchBox } from "@/components/browser/search-box";
import { Button } from "@/components/ui/button";
import { useBrowseSearch, useUpdateBrowseSearch } from "@/hooks/use-browse-search";
import { cn } from "@/lib/utils";

export type Crumbs = { section: string; page: string; mono?: boolean };

/** Where you are, search and the filter toggle. Doubles as the window's drag handle. */
export function BrowserTopbar({ crumbs }: { crumbs: Crumbs }) {
  const { filter } = useBrowseSearch();
  const updateSearch = useUpdateBrowseSearch();

  return (
    <div data-tauri-drag-region className="flex h-12 flex-none items-center gap-2 border-b px-5">
      <Breadcrumb className="min-w-0">
        <BreadcrumbList className="flex-nowrap gap-2 text-sm sm:gap-2">
          <BreadcrumbItem className="shrink-0">{crumbs.section}</BreadcrumbItem>
          <BreadcrumbSeparator className="shrink-0" />
          <BreadcrumbItem className="min-w-0">
            <BreadcrumbPage className={cn("truncate", crumbs.mono && "font-mono text-xs")}>
              {crumbs.page}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <span data-tauri-drag-region className="flex-1 self-stretch" />
      <SearchBox />
      <Button
        variant="outline"
        size="sm"
        title="Filter (⇧F)"
        onClick={() => void updateSearch({ filter: filter ? undefined : {} })}
        className={cn("rounded-full bg-transparent", filter && "border-primary")}
      >
        <ListFilterIcon />
        Filter
      </Button>
    </div>
  );
}
