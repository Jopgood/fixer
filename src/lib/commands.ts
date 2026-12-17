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
