import type { KeyCommand } from "@/lib/commands";

/**
 * Every keyboard shortcut, in one place, so a key is registered and shown in
 * the command menu from the same definition. `Mod` is ⌘ on the Mac.
 */
export const SHORTCUTS = {
  commandMenu: "Mod+K",
  present: "Mod+P",
  rebuildIndex: "Mod+Shift+R",
  search: "Mod+F",
  filter: "Shift+F",
  toggleDetails: "Mod+I",
  favourite: "F",
  acceptSuggestions: "A",
  rejectSuggestions: "Shift+A",
  addToCollection: "C",
  rename: "R",
  addTag: "T",
  openLarge: "Enter",
  toggleLarge: "Space",
  back: "Escape",
  delete: "Mod+Backspace",
  restore: "Mod+Backspace",
  deleteForGood: "Mod+Alt+Backspace",
  keep: "K",
  remove: "X",
  skip: "S",
  undoReview: "Z",
  reviewView: "G",
  previous: "ArrowLeft",
  next: "ArrowRight",
  playPause: "Space",
  zoomIn: "Mod+=",
  zoomOut: "Mod+-",
  zoomToFit: "Mod+0",
  contextMenu: "Control+Enter",
  moveUp: "Alt+ArrowUp",
  moveDown: "Alt+ArrowDown",
} as const;

/** Number keys set the rating; 0 clears it. */
export const RATING_KEYS = ["0", "1", "2", "3", "4", "5"] as const;

/**
 * For the keys built on ⌘⌫: in a field they belong to the text, and holding
 * one down doesn't run on through the photos after it.
 */
export function deleteHotkey({ shortcut, run, enabled }: KeyCommand) {
  return { hotkey: shortcut, callback: run, options: { enabled, ignoreInputs: true, requireReset: true } };
}
