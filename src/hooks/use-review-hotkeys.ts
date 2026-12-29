import { useHotkeys } from "@tanstack/react-hotkeys";

import { useReviewCommands } from "@/hooks/use-review-commands";

export function useReviewHotkeys() {
  const { undo, remove, skip, keep, favourite, previous, next, zoom, clear, views } = useReviewCommands();

  useHotkeys([
    // Held down, these would run on through photos nobody has looked at.
    ...[undo, remove, skip, keep, favourite].map(({ shortcut, run, enabled }) => ({
      hotkey: shortcut,
      callback: run,
      options: { enabled, requireReset: true },
    })),
    ...[previous, next, ...zoom, clear].map(({ shortcut, run, enabled }) => ({
      hotkey: shortcut,
      callback: run,
      options: { enabled },
    })),
    ...views.flatMap(({ shortcut, run, enabled }) =>
      shortcut ? { hotkey: shortcut, callback: run, options: { enabled } } : [],
    ),
  ]);
}
