import { FolderSearchIcon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { revealInFinder, useForgetRecentVault } from "@/lib/api/vault";
import { reported } from "@/lib/query-client";

export function RecentVault({ path, onOpen }: { path: string; onOpen: () => void }) {
  const forget = useForgetRecentVault();
  const name = path.split("/").pop();
  const actions = [
    { label: "Reveal in Finder", icon: FolderSearchIcon, run: () => revealInFinder(path).catch(reported) },
    { label: "Remove from list", icon: XIcon, run: () => forget.mutateAsync(path).catch(reported) },
  ];

  return (
    <div className="group flex items-center gap-0.5 rounded-lg pr-1.5 hover:bg-accent">
      <button onClick={onOpen} className="flex min-w-0 flex-1 flex-col gap-0.5 px-2.5 py-2 text-left">
        <span className="font-semibold">{name}</span>
        <span className="truncate font-mono text-[11px] text-muted-foreground">{path}</span>
      </button>
      {actions.map(({ label, icon: Icon, run }) => (
        <Tooltip key={label}>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={label}
              onClick={() => void run()}
              className="text-muted-foreground opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
            >
              <Icon />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{label}</TooltipContent>
        </Tooltip>
      ))}
    </div>
  );
}
