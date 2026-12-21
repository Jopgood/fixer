import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useBrowseSearch } from "@/hooks/use-browse-search";
import { useTurnOnSmartSearch } from "@/hooks/use-turn-on-smart-search";
import { useSmartSearch } from "@/lib/api/smart-search";
import { formatMegabytes } from "@/lib/format";
import { parseQuery } from "@/lib/search";

/** Offered the first time words are searched while smart search is off. */
export function SmartSearchBanner() {
  const { q } = useBrowseSearch();
  const smart = useSmartSearch();
  const { turnOn, pending } = useTurnOnSmartSearch();
  const [dismissed, setDismissed] = useState(false);
  if (dismissed || !smart || smart.installed || !parseQuery(q).words) return null;

  return (
    <div className="flex items-center gap-3 border-b px-5 py-1.5 text-xs">
      <span className="flex-1 text-muted-foreground">
        Find photos by what's in them, not only their tags. Smart search runs on this Mac and needs a one-time{" "}
        {formatMegabytes(smart.downloadBytes)} download.
      </span>
      <Button variant="ghost" size="sm" onClick={() => setDismissed(true)}>
        Not now
      </Button>
      <Button size="sm" disabled={pending} onClick={() => void turnOn()}>
        {pending ? "Downloading…" : "Turn on"}
      </Button>
    </div>
  );
}
