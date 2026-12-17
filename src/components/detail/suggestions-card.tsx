import { SparkleIcon } from "lucide-react";
import type { MouseEvent } from "react";

import { TypedText } from "@/components/detail/typed-text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useSelectionActions } from "@/hooks/use-selection-actions";
import type { Asset, Suggestion } from "@/lib/api/assets";
import { formatRelativeTime, pluralize } from "@/lib/format";
import { tagLeaf } from "@/lib/tags";

/** A caption younger than this is typed out as it arrives. */
const FRESH_MS = 5000;

const HOW = "Click to accept, ⌥-click to reject";

/**
 * AI suggestions waiting on this photo, in a dashed moss box: nothing here is
 * fact until accepted. Click one to accept it, ⌥-click to reject; A and ⇧A
 * accept or reject the lot.
 */
export function SuggestionsCard({ asset }: { asset: Asset }) {
  const { review } = useSelectionActions();
  if (!asset.suggestions.length) return null;

  const suggestions = [...asset.suggestions].sort((a, b) => b.confidence - a.confidence);
  const caption = suggestions.find((s) => s.kind === "caption");
  const chips = suggestions.filter((s) => s.kind !== "caption");
  const newest = suggestions[0]?.created ?? "";
  const decide = (suggestion: Suggestion) => (event: MouseEvent) => review(!event.altKey, suggestion);

  return (
    <section className="flex flex-col gap-2 rounded-lg border border-dashed border-primary p-2.5">
      <div className="flex items-center gap-2.5">
        <SparkleIcon className="size-3 text-primary" />
        <span className="flex-1 text-[11px] text-muted-foreground">
          {pluralize(suggestions.length, "suggestion")} · {formatRelativeTime(newest)}
        </span>
        <Button
          variant="link"
          size="xs"
          className="h-auto px-0 text-muted-foreground"
          title="Accept all (A)"
          onClick={() => review(true)}
        >
          Accept all
        </Button>
        <Button
          variant="link"
          size="xs"
          className="h-auto px-0 text-muted-foreground"
          title="Reject all (⇧A)"
          onClick={() => review(false)}
        >
          Reject
        </Button>
      </div>
      {caption && (
        <button
          type="button"
          title={HOW}
          onClick={decide(caption)}
          className="text-left text-xs leading-normal"
        >
          <TypedText text={caption.value} fresh={Date.now() - Date.parse(caption.created) < FRESH_MS} />
        </button>
      )}
      <div className="flex flex-wrap gap-1.5">
        {chips.map((suggestion) => (
          <Badge
            key={suggestion.kind + suggestion.value}
            variant="suggestion"
            asChild
            className="h-[22px] px-2 font-normal"
          >
            <button type="button" title={HOW} onClick={decide(suggestion)}>
              {suggestion.kind === "place" ? `${suggestion.value}?` : tagLeaf(suggestion.value)}
            </button>
          </Badge>
        ))}
      </div>
    </section>
  );
}
