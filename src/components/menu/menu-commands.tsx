import { useFormatForDisplay } from "@tanstack/react-hotkeys";
import { Fragment, useContext } from "react";

import {
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
} from "@/components/ui/context-menu";
import { offeredSections, type Command, type MenuSections } from "@/lib/commands";
import { MenuRunContext } from "@/lib/menu-run";

/** Commands as the items of a context menu, with a line between sections. */
export function MenuCommands({ heading, sections }: { heading?: string; sections: MenuSections }) {
  const run = useContext(MenuRunContext);
  const formatForDisplay = useFormatForDisplay();

  const item = (command: Command, position: number) => (
    <ContextMenuItem key={position} onSelect={() => run(command.run)}>
      <span className="truncate">{command.label}</span>
      {command.shortcut && (
        <ContextMenuShortcut className="pl-4 font-mono tracking-normal">
          {formatForDisplay(command.shortcut)}
        </ContextMenuShortcut>
      )}
    </ContextMenuItem>
  );

  return (
    <>
      {heading && (
        <ContextMenuLabel className="text-xs font-normal text-muted-foreground">{heading}</ContextMenuLabel>
      )}
      {offeredSections(sections).map((section, index) => (
        <Fragment key={index}>
          {index > 0 && <ContextMenuSeparator />}
          {section.map((entry, position) =>
            "submenu" in entry ? (
              <ContextMenuSub key={position}>
                <ContextMenuSubTrigger>{entry.label}</ContextMenuSubTrigger>
                <ContextMenuSubContent
                  className="max-w-80 min-w-44"
                  onEscapeKeyDown={(event) => event.stopPropagation()}
                >
                  <MenuCommands sections={entry.submenu} />
                </ContextMenuSubContent>
              </ContextMenuSub>
            ) : (
              item(entry, position)
            ),
          )}
        </Fragment>
      ))}
    </>
  );
}
