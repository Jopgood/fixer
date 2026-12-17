import { XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

/** Takes a row out of the kit. Rolls that named it keep their text. */
export function RemoveRowButton({ onRemove }: { onRemove: () => void }) {
  return (
    <Button variant="ghost" size="icon-sm" title="Remove" aria-label="Remove" onClick={onRemove} className="text-muted-foreground">
      <XIcon />
    </Button>
  );
}
