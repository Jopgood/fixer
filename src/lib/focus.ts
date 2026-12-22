import type { MouseEvent } from "react";

/** The first click selects everything, so typing replaces it. */
export function focusWithoutCaret(e: MouseEvent<HTMLInputElement>) {
  if (document.activeElement === e.currentTarget) return;
  e.preventDefault();
  e.currentTarget.focus();
}
