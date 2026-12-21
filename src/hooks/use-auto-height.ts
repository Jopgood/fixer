import { useLayoutEffect, type RefObject } from "react";

/** WebKit before Safari 26.2 lacks `field-sizing: content`, and Fixer runs on macOS 14 and up. */
export function useAutoHeight(ref: RefObject<HTMLTextAreaElement | null>, value: string, enabled: boolean) {
  useLayoutEffect(() => {
    const field = ref.current;
    if (!enabled || !field || CSS.supports("field-sizing", "content")) return;
    field.style.height = "auto";
    const borders = field.offsetHeight - field.clientHeight;
    field.style.height = `${field.scrollHeight + borders}px`;
  }, [ref, value, enabled]);
}
