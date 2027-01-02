import { HotkeysProvider, useFormatForDisplay } from "@tanstack/react-hotkeys";
import { useEffect, useState } from "react";

import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command";
import type { Command } from "@/lib/commands";
import { useCommands } from "@/hooks/use-commands";
import { uiStore, useUi } from "@/stores/ui-store";

export function CommandMenu() {
  const { open, query } = useUi((s) => s.commandMenu);

  return (
    <CommandDialog
      open={open}
      onOpenChange={(next) => !next && uiStore.actions.closeCommandMenu()}
      showCloseButton={false}
      className="top-[14vh] translate-y-0 bg-popover sm:max-w-[560px]"
    >
      {/* While open, the grid's single-key shortcuts stay quiet. */}
      <HotkeysProvider scope="command-menu" exclusive>
        <CommandMenuContent initialQuery={query} />
      </HotkeysProvider>
    </CommandDialog>
  );
}

function CommandMenuContent({ initialQuery }: { initialQuery: string }) {
  const groups = useCommands();
  const [search, setSearch] = useState("");
  const formatForDisplay = useFormatForDisplay();

  // cmdk highlights the first match only when the search changes after it mounts.
  useEffect(() => {
    setSearch(initialQuery);
  }, [initialQuery]);

  const run = (command: Command) => {
    uiStore.actions.closeCommandMenu();
    command.run();
  };

  return (
    <>
      <CommandInput placeholder="Type a command…" value={search} onValueChange={setSearch} />
      <CommandList className="max-h-[360px]">
        <CommandEmpty>No matching command</CommandEmpty>
        {groups.map((group) => (
          <CommandGroup key={group.heading} heading={group.heading}>
            {group.commands.map((command) => (
              <CommandItem key={command.label} value={command.label} onSelect={() => run(command)}>
                {command.label}
                {command.shortcut && (
                  <CommandShortcut className="font-mono tracking-normal">
                    {formatForDisplay(command.shortcut)}
                  </CommandShortcut>
                )}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </>
  );
}
