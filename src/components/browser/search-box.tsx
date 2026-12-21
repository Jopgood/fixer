import { SearchIcon } from "lucide-react";
import { useRef } from "react";

import { Input } from "@/components/ui/input";
import { useBrowseSearch, useUpdateBrowseSearch } from "@/hooks/use-browse-search";
import { useFocusRequest } from "@/hooks/use-focus-request";
import { cn } from "@/lib/utils";

export function SearchBox() {
  const { q } = useBrowseSearch();
  const updateSearch = useUpdateBrowseSearch();
  const ref = useRef<HTMLInputElement>(null);
  useFocusRequest("search", ref);

  return (
    <div className="relative w-64">
      <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={ref}
        type="search"
        aria-label="Search"
        placeholder="Search  stock:portra place:boston"
        value={q}
        onChange={(e) => void updateSearch({ q: e.target.value || undefined })}
        onKeyDown={(e) => e.key === "Escape" && e.currentTarget.blur()}
        className={cn("h-8 rounded-full bg-transparent pl-8 text-xs", q && "border-primary")}
      />
    </div>
  );
}
