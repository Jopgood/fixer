import { SearchIcon } from "lucide-react";
import { useRef } from "react";

import { Button } from "@/components/ui/button";
import { ButtonTooltip } from "@/components/ui/button-tooltip";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { useBrowseSearch, useUpdateBrowseSearch } from "@/hooks/use-browse-search";
import { useFocusRequest } from "@/hooks/use-focus-request";
import { SHORTCUTS } from "@/lib/shortcuts";
import { uiStore } from "@/stores/ui-store";

/** Enter keeps the search as a chip; Escape drops it. */
export function SearchField() {
  const { q } = useBrowseSearch();
  const updateSearch = useUpdateBrowseSearch();
  const ref = useRef<HTMLInputElement>(null);
  useFocusRequest("search", ref);

  const cancel = () => {
    uiStore.actions.closeSearch();
    void updateSearch({ q: undefined });
  };

  return (
    <div className="relative min-w-0 flex-1">
      <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={ref}
        aria-label="Search"
        placeholder="Search, or stock:portra place:boston"
        value={q}
        onChange={(e) => void updateSearch({ q: e.target.value || undefined })}
        onKeyDown={(e) => {
          if (e.key === "Enter") uiStore.actions.closeSearch();
          if (e.key === "Escape") cancel();
        }}
        className="rounded-full pr-12 pl-8"
      />
      <ButtonTooltip label="Close search" shortcut={SHORTCUTS.back} side="bottom">
        <Button
          variant="ghost"
          size="xs"
          aria-label="Close search"
          onClick={cancel}
          className="absolute top-1/2 right-1 h-5 -translate-y-1/2 px-1"
        >
          <Kbd className="h-4 bg-transparent">esc</Kbd>
        </Button>
      </ButtonTooltip>
    </div>
  );
}
