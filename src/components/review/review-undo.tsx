import { ButtonTooltip } from "@/components/ui/button-tooltip";
import { Button } from "@/components/ui/button";
import { useReviewCommands } from "@/hooks/use-review-commands";

export function ReviewUndo() {
  const { undo } = useReviewCommands();

  return (
    <ButtonTooltip label={undo.label} shortcut={undo.shortcut}>
      <Button variant="ghost" size="sm" disabled={!undo.enabled} onClick={undo.run}>
        {undo.label}
      </Button>
    </ButtonTooltip>
  );
}
