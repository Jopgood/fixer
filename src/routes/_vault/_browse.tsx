import { createFileRoute, stripSearchParams } from "@tanstack/react-router";

import { browseSearchSchema } from "@/lib/browse-search";

/** The grid views. Pathless: it only declares the search params they share. */
export const Route = createFileRoute("/_vault/_browse")({
  validateSearch: browseSearchSchema,
  // The default tab needn't be spelled out in every URL.
  search: { middlewares: [stripSearchParams({ tab: "all" })] },
});
