import { SquareCheckIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { Command } from "@/lib/commands";

export function StartReviewButton({ command, className }: { command: Command; className?: string }) {
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={command.enabled === false}
      onClick={command.run}
      className={className}
    >
      <SquareCheckIcon data-icon="inline-start" />
      {command.label}
    </Button>
  );
}
