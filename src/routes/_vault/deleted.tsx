import { createFileRoute } from "@tanstack/react-router";

import { DeletedBrowser } from "@/components/browser/deleted-browser";

export const Route = createFileRoute("/_vault/deleted")({
  staticData: { view: "deleted" },
  component: DeletedBrowser,
});
