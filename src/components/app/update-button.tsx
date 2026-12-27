import { CircleArrowUpIcon } from "lucide-react";

import { RailButton } from "@/components/app/rail-button";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useRestart } from "@/hooks/use-restart";
import { uiStore, useUi } from "@/stores/ui-store";

/** Shown once a new version is downloaded: what's in it, and the restart that installs it. */
export function UpdateButton() {
  const open = useUi((s) => s.updateOpen);
  const { ready, waitingFor, canRestart, restart } = useRestart();
  if (!ready) return null;

  const notes = ready.notes.split("\n").filter((line) => line.trim());

  return (
    <Popover open={open} onOpenChange={uiStore.actions.setUpdateOpen}>
      <PopoverTrigger asChild>
        <RailButton
          icon={CircleArrowUpIcon}
          label={`Restart to update to ${ready.version}`}
          quiet={open}
          active={open}
          className="text-primary hover:text-primary"
        />
      </PopoverTrigger>
      <PopoverContent
        side="right"
        align="end"
        aria-label="Update ready"
        className="flex w-[308px] flex-col gap-3.5"
      >
        <div className="flex flex-col gap-2">
          <h2 className="font-semibold">Fixer {ready.version} is ready</h2>
          {notes.length > 0 && (
            <ul className="m-0 max-h-60 list-disc overflow-y-auto pl-4 text-muted-foreground">
              {notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}
        </div>
        {waitingFor && (
          <p className="text-xs text-muted-foreground">{waitingFor} You can restart when it finishes.</p>
        )}
        <div className="flex gap-2">
          <Button className="flex-1" disabled={!canRestart} onClick={restart}>
            Restart now
          </Button>
          <Button variant="outline" className="flex-1" onClick={() => uiStore.actions.setUpdateOpen(false)}>
            Later
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
