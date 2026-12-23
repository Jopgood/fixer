const TRIGGER = "[data-slot=context-menu-trigger]:not([data-disabled])";
const TEXT_FIELD = "input, textarea, [contenteditable=true]";

/** Marks what the photo menu opens on: a tile or the large photo, or with no id the grid around the tiles. */
export const photoMenuTarget = (id?: number) => ({ "data-photo-menu": id ?? "" });

/** The photo a right-click landed on, or null between tiles. */
export function photoIdAt(target: EventTarget | null): number | null {
  const id = target instanceof Element && target.closest<HTMLElement>("[data-photo-menu]")?.dataset.photoMenu;
  return id ? Number(id) : null;
}

/** The photo as drawn now: while one is shown large, its tile is still there but hidden. */
export function photoElement(id: number): Element | null {
  const drawn = [...document.querySelectorAll(`[data-photo-menu="${id}"]`)];
  return drawn.find((element) => element.getClientRects().length > 0) ?? null;
}

/** The focused element, if a menu other than the photos' opens on it, such as a sidebar row's. */
export function focusedMenuElement(): Element | null {
  const active = document.activeElement;
  const trigger = active?.closest(TRIGGER);
  return trigger && !trigger.matches("[data-photo-menu]") ? active : null;
}

/** Open an element's menu from the keyboard, as a right-click on its middle would. */
export function openContextMenu(element: Element) {
  element.scrollIntoView({ block: "nearest" });
  const { left, top, width, height } = element.getBoundingClientRect();
  element.dispatchEvent(
    new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      clientX: left + width / 2,
      clientY: top + height / 2,
    }),
  );
}

export const isTextField = (target: EventTarget | null) =>
  target instanceof Element && target.closest(TEXT_FIELD) !== null;

export function isSelectedText(x: number, y: number): boolean {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed) return false;
  return [...selection.getRangeAt(0).getClientRects()].some(
    ({ left, right, top, bottom }) => x >= left && x <= right && y >= top && y <= bottom,
  );
}
