import { CopyIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useSelectionCommands } from "@/hooks/use-selection-commands";

/** For the selected photos. Nothing when none of them are linked with their originals at hand. */
export function CopyIntoVaultButton({ className }: { className?: string }) {
  const { copyIntoVault } = useSelectionCommands();
  if (!copyIntoVault.enabled) return null;

  return (
    <Button variant="outline" size="sm" className={className} onClick={copyIntoVault.run}>
      <CopyIcon data-icon="inline-start" />
      {copyIntoVault.label}
    </Button>
  );
}
