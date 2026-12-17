import { createFileRoute } from "@tanstack/react-router";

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
      title="Suggestions"
      header={<SuggestionGroups />}
      showTabs={false}
      emptyMessage="Nothing waiting. Suggest tags for a roll from ⌘K."
    />
  );
}
