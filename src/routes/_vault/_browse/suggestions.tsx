import { createFileRoute } from "@tanstack/react-router";
import { SparklesIcon } from "lucide-react";

import { PhotoBrowser } from "@/components/browser/photo-browser";
import { SuggestionGroups } from "@/components/browser/suggestion-groups";

export const Route = createFileRoute("/_vault/_browse/suggestions")({
  staticData: { view: "suggestions" },
  component: Suggestions,
});

function Suggestions() {
  return (
    <PhotoBrowser
      crumbs={{ section: "Library", page: "Suggestions" }}
      header={<SuggestionGroups />}
      quickFilters={["tags", "places", "captions"]}
      empty={{
        Icon: SparklesIcon,
        title: "Nothing waiting",
        description: "Select photos and suggest tags from ⌘K.",
      }}
    />
  );
}
