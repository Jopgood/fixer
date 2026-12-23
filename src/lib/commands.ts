import type { RegisterableHotkey } from "@tanstack/react-hotkeys";

export type Command = {
  label: string;
  /** In TanStack Hotkeys' spelling; shown beside the label. */
  shortcut?: RegisterableHotkey;
  run: () => void;
  /** Off: hidden from the menu, and its key does nothing. */
  enabled?: boolean;
};

/** A command bound to a key (spelt out rather than an intersection, which TypeScript can't resolve here). */
export type KeyCommand = { label: string; shortcut: RegisterableHotkey; run: () => void; enabled: boolean };

export type CommandGroup = { heading: string; commands: Command[] };

/** A context menu's items, in runs with a line between them. */
export type MenuSections = (Command | { label: string; submenu: MenuSections })[][];

/** What's left of a menu once commands that are off, and sections left empty, are taken out. */
export function offeredSections(sections: MenuSections): MenuSections {
  return sections
    .map((section) =>
      section.filter((entry) =>
        "submenu" in entry ? offeredSections(entry.submenu).length > 0 : entry.enabled !== false,
      ),
    )
    .filter((section) => section.length > 0);
}
