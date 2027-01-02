import { PencilIcon } from "lucide-react";

import { FilterChips } from "@/components/browser/filter-chips";
import { FilterMenu } from "@/components/browser/filter-menu";
import { QuickFilters } from "@/components/browser/quick-filters";
import { SearchField } from "@/components/browser/search-field";
import { DetailPanelTrigger } from "@/components/detail/detail-panel-trigger";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFilters } from "@/hooks/use-filters";
import { useSavedViewCommands } from "@/hooks/use-saved-view-commands";
import type { QuickFilterId } from "@/lib/quick-filters";
import { uiStore, useUi } from "@/stores/ui-store";

/** A saved view's place for the filter bar: its name and filters, shown while it is edited. */
export function SavedViewBar({ quickFilters }: { quickFilters: readonly QuickFilterId[] }) {
  const searchOpen = useUi((s) => s.searchOpen);
  const { active } = useFilters();
  const { editing, name, edit, saveEdit, cancelEdit } = useSavedViewCommands();

  if (!editing) {
    return (
      <div className="flex flex-none items-center justify-end gap-2 p-2">
        <Button variant="ghost" size="sm" onClick={edit.run}>
          <PencilIcon className="size-3.5" />
          Edit view
        </Button>
        <DetailPanelTrigger />
      </div>
    );
  }

  return (
    <div className="flex-none p-2">
      <div className="rounded-lg border bg-muted/30">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (saveEdit.enabled) saveEdit.run();
          }}
          className="flex items-center gap-2 border-b p-2.5"
        >
          <Input
            aria-label="View name"
            placeholder="Name"
            autoComplete="off"
            value={name}
            onChange={(e) => uiStore.actions.nameEditedView(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && cancelEdit.run()}
            className="min-w-0 flex-1 font-medium"
          />
          <Button type="button" variant="ghost" size="sm" onClick={cancelEdit.run}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={!saveEdit.enabled}>
            Save
          </Button>
        </form>
        <div className="flex flex-col gap-2 p-2.5">
          <div className="flex h-7 items-center gap-2">
            {searchOpen ? <SearchField /> : <QuickFilters ids={quickFilters} />}
            <FilterMenu />
            <DetailPanelTrigger />
          </div>
          <FilterChips clearable={false} className="border-0 bg-transparent p-0" />
          {!active && !saveEdit.enabled && (
            <p className="text-xs text-muted-foreground">A view needs at least one filter.</p>
          )}
        </div>
      </div>
    </div>
  );
}
