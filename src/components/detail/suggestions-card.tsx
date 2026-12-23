import { SparkleIcon } from "lucide-react";
import type { MouseEvent } from "react";

import { TypedText } from "@/components/detail/typed-text";
import { CommandContextMenu } from "@/components/menu/command-context-menu";
import { MenuCommands } from "@/components/menu/menu-commands";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ButtonTooltip } from "@/components/ui/button-tooltip";
import { useSelectionActions } from "@/hooks/use-selection-actions";
import type { Asset, Suggestion } from "@/lib/api/assets";
import { formatRelativeTime, pluralize } from "@/lib/format";
import { SHORTCUTS } from "@/lib/shortcuts";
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
  const menu = (suggestion: Suggestion) => (
    <MenuCommands
      sections={[
        [
          { label: "Accept", run: () => review(true, suggestion) },
          { label: "Reject", run: () => review(false, suggestion) },
        ],
      ]}
    />
  );

  return (
    <section className="flex flex-col gap-2 rounded-lg border border-dashed border-primary p-2.5">
      <div className="flex items-center gap-2.5">
        <SparkleIcon className="size-3 text-primary" />
        <span className="flex-1 text-[11px] text-muted-foreground">
          {pluralize(suggestions.length, "suggestion")} · {formatRelativeTime(newest)}
        </span>
        <ButtonTooltip label="Accept all" shortcut={SHORTCUTS.acceptSuggestions}>
          <Button
            variant="link"
            size="xs"
            className="h-auto px-0 text-muted-foreground"
            onClick={() => review(true)}
          >
            Accept all
          </Button>
        </ButtonTooltip>
        <ButtonTooltip label="Reject all" shortcut={SHORTCUTS.rejectSuggestions}>
          <Button
            variant="link"
            size="xs"
            className="h-auto px-0 text-muted-foreground"
            onClick={() => review(false)}
          >
            Reject
          </Button>
        </ButtonTooltip>
      </div>
      {caption && (
        <CommandContextMenu content={menu(caption)}>
          <div>
            <ButtonTooltip label={HOW}>
              <button type="button" onClick={decide(caption)} className="text-left text-xs leading-normal">
                <TypedText text={caption.value} fresh={Date.now() - Date.parse(caption.created) < FRESH_MS} />
              </button>
            </ButtonTooltip>
          </div>
        </CommandContextMenu>
      )}
      <div className="flex flex-wrap gap-1.5">
        {chips.map((suggestion) => (
          <CommandContextMenu key={suggestion.kind + suggestion.value} content={menu(suggestion)}>
            <span className="inline-flex max-w-full">
              <ButtonTooltip label={HOW}>
                <Badge variant="suggestion" asChild className="h-[22px] px-2 font-normal">
                  <button type="button" onClick={decide(suggestion)}>
                    {suggestion.kind === "place" ? `${suggestion.value}?` : tagLeaf(suggestion.value)}
                  </button>
                </Badge>
              </ButtonTooltip>
            </span>
          </CommandContextMenu>
        ))}
      </div>
    </section>
  );
}
