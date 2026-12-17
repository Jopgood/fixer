import type { ReactNode } from "react";

import { BrowserTabs } from "@/components/browser/browser-tabs";

/** The view's title block, which scrolls away with the grid. */
export function BrowserHeader({
  title,
  children,
  showTabs,
}: {
  title: ReactNode;
  /** Under the title: a roll's chips, the suggestion groups. */
  children?: ReactNode;
  showTabs: boolean;
}) {
  return (
    <header className="flex flex-col gap-3.5 px-5 pt-5">
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      {children}
      {showTabs && (
        <div className="border-b pb-3">
          <BrowserTabs />
        </div>
      )}
    </header>
  );
}
