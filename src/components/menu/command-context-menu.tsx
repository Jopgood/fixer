import { useRef, type ReactElement, type ReactNode } from "react";

import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "@/components/ui/context-menu";
import { MenuRunContext } from "@/lib/menu-run";

/**
 * A right-click menu on `children`, one element that takes a ref and DOM props.
 * `content` is a `MenuCommands`, or a component drawing one, which mounts only while the menu is open.
 */
export function CommandContextMenu({
  content,
  disabled,
  children,
}: {
  content: ReactNode;
  disabled?: boolean;
  children: ReactElement;
}) {
  const chosen = useRef<() => void>(undefined);

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild disabled={disabled}>
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent
        className="max-w-80 min-w-52"
        // The menu may be gone before the key reaches the page's shortcuts, so its own keys stop here.
        onKeyDown={(event) => event.stopPropagation()}
        onEscapeKeyDown={(event) => event.stopPropagation()}
        onCloseAutoFocus={() => {
          const run = chosen.current;
          chosen.current = undefined;
          // Radix gives focus back right after this.
          if (run) queueMicrotask(run);
        }}
      >
        <MenuRunContext value={(run) => (chosen.current = run)}>{content}</MenuRunContext>
      </ContextMenuContent>
    </ContextMenu>
  );
}
