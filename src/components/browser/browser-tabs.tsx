import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useBrowseSearch, useUpdateBrowseSearch } from "@/hooks/use-browse-search";
import { useAllTags } from "@/hooks/use-all-tags";
import { useViewAssets } from "@/hooks/use-view-assets";
import { BROWSE_TABS, type BrowseTab } from "@/lib/browse-search";
import { selectTab } from "@/lib/views";

const LABELS: Record<BrowseTab, string> = { all: "All", favourites: "Favourites", untagged: "Untagged" };

/** All · Favourites · Untagged over the grid, each with its count after filters. */
export function BrowserTabs() {
  const { filtered } = useViewAssets();
  const { tab } = useBrowseSearch();
  const updateSearch = useUpdateBrowseSearch();
  // Until anything is tagged, "Untagged" would just repeat "All".
  const anyTags = useAllTags().length > 0;

  const counts: Record<BrowseTab, number> = {
    all: filtered.length,
    favourites: selectTab(filtered, "favourites").length,
    untagged: selectTab(filtered, "untagged").length,
  };

  return (
    <Tabs value={tab} onValueChange={(value) => void updateSearch({ tab: value as BrowseTab })}>
      <TabsList className="h-auto gap-1 bg-transparent p-0">
        {BROWSE_TABS.filter((t) => t !== "untagged" || anyTags).map((t) => (
          <TabsTrigger
            key={t}
            value={t}
            className="h-[26px] flex-none px-2.5 font-normal text-muted-foreground data-[state=active]:bg-accent data-[state=active]:text-foreground data-[state=active]:shadow-none dark:data-[state=active]:border-transparent dark:data-[state=active]:bg-accent"
          >
            {LABELS[t]} <span className="text-muted-foreground">{counts[t].toLocaleString()}</span>
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
