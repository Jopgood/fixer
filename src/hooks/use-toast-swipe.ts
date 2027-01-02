import { useEffect, type RefObject } from "react";

/** A trackpad sends no event when the fingers lift, so a swipe ends after this long without one. */
const SWIPE_ENDS_AFTER_MS = 120;
/** Far enough to let go of the toast at once, rather than once the scroll's momentum runs out. */
const THROW_DISTANCE = 120;
/** The mouse's id in every browser. Sonner captures the pointer, which fails for an unknown one. */
const MOUSE_POINTER_ID = 1;

type Swipe = {
  /** Null once it's let go, or when it began as a vertical scroll. */
  toast: HTMLElement | null;
  startX: number;
  startY: number;
  distance: number;
  end: number;
};

/**
 * A two-finger sideways swipe over a toast moves and dismisses it, like a Mac
 * notification. Sonner only knows dragging, so the swipe is played to it as a drag.
 */
export function useToastSwipe(toaster: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = toaster.current;
    if (!element) return;
    let swipe: Swipe | null = null;

    const drag = (type: "pointerdown" | "pointermove" | "pointerup", { toast, ...at }: Swipe) =>
      toast?.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerId: MOUSE_POINTER_ID,
          pointerType: "mouse",
          clientX: at.startX + at.distance,
          clientY: at.startY,
        }),
      );

    const letGo = () => {
      if (!swipe) return;
      drag("pointerup", swipe);
      swipe.toast = null;
    };

    const finish = () => {
      letGo();
      swipe = null;
      window.removeEventListener("wheel", onWheel);
    };

    // On the window, because the toast moves out from under the pointer.
    const onWheel = (event: WheelEvent) => {
      if (!swipe) return;
      event.preventDefault();
      window.clearTimeout(swipe.end);
      swipe.end = window.setTimeout(finish, SWIPE_ENDS_AFTER_MS);
      if (!swipe.toast) return;
      swipe.distance -= event.deltaX;
      drag("pointermove", swipe);
      if (swipe.distance > THROW_DISTANCE) letGo();
    };

    const onStart = (event: WheelEvent) => {
      if (swipe || event.ctrlKey || !(event.target instanceof Element)) return;
      const toast = event.target.closest<HTMLElement>("[data-sonner-toast]");
      if (!toast) return;
      const sideways = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      swipe = {
        toast: sideways ? toast : null,
        startX: event.clientX,
        startY: event.clientY,
        distance: 0,
        end: 0,
      };
      drag("pointerdown", swipe);
      // The event that started it reaches this next, on its way up.
      window.addEventListener("wheel", onWheel, { passive: false });
    };

    element.addEventListener("wheel", onStart, { passive: false });
    return () => {
      element.removeEventListener("wheel", onStart);
      window.clearTimeout(swipe?.end);
      finish();
    };
  }, [toaster]);
}
