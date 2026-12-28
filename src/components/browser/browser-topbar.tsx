import type { ReactNode } from "react";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

export type Crumbs = {
  /** A link when it's a page of its own. */
  section: ReactNode;
  page: string;
};

/** Where you are. Doubles as the window's drag handle. */
export function BrowserTopbar({ crumbs, children }: { crumbs: Crumbs; children?: ReactNode }) {
  return (
    <div data-tauri-drag-region className="flex h-12 flex-none items-center gap-2 border-b px-5">
      <Breadcrumb className="min-w-0">
        <BreadcrumbList className="flex-nowrap gap-2 text-sm sm:gap-2">
          <BreadcrumbItem className="shrink-0">{crumbs.section}</BreadcrumbItem>
          <BreadcrumbSeparator className="shrink-0" />
          <BreadcrumbItem className="min-w-0">
            <BreadcrumbPage className="truncate">{crumbs.page}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      {children && <div className="ml-auto flex flex-none items-center gap-2">{children}</div>}
    </div>
  );
}
