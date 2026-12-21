import { createFileRoute } from "@tanstack/react-router";

import { browseSearchSchema } from "@/lib/browse-search";

/** The grid views. Pathless: it only declares the search params they share. */
export const Route = createFileRoute("/_vault/_browse")({
  validateSearch: browseSearchSchema,
});
