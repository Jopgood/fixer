import { useEffect, useRef, type RefObject } from "react";

import { FIT, isZoomed, panBy, zoomAt, type Frame, type Point, type Zoom } from "@/lib/zoom";
import { uiStore } from "@/stores/ui-store";

/**
 * WebKit's own trackpad pinch, which is what the Mac app gets: `scale` runs
 * from 1 at the start of the pinch. Not in TypeScript's DOM types.
 */
type GestureEvent = UIEvent & { scale: number; clientX: number; clientY: number };

/** Pixels per line, for a mouse wheel that reports in lines. */
const LINE_HEIGHT = 16;
/** How fast a ⌃-scroll zooms, per pixel of scroll. */
const WHEEL_ZOOM_RATE = 0.01;
/** Where a double-click goes when the original is no bigger than the screen. */
const DOUBLE_CLICK_SCALE = 2;

/**
 * Pinch, scroll, drag and double-click to zoom and move the photo inside
 * `view`, writing the zoom to the UI store.
 *
 * - Trackpad pinch: WebKit's gesture events; Chrome and Firefox (`pnpm dev` in
 *   a browser) send ⌃-scroll instead, as a mouse's ⌃-scroll does everywhere.
 * - Two-finger scroll or drag: moves the photo while zoomed in.
 * - Double-click: to 100% (one original pixel per screen pixel) and back to fit.
 *
 * `frame` is null until the photo has loaded and the view has been measured.
 * `actual` is the scale of 100%, when the original's size is known.
 */
export function usePinchZoom(
  view: RefObject<HTMLElement | null>,
  frame: Frame | null,
  actual: number | null,
) {
  const latest = useRef({ frame, actual });
  useEffect(() => {
    latest.current = { frame, actual };
  }, [frame, actual]);

  useEffect(() => {
    const element = view.current;
    if (!element) return;

    const zoom = () => uiStore.state.zoom;
    const set = (next: Zoom) => uiStore.actions.setZoom(next);
    const local = (event: { clientX: number; clientY: number }): Point => {
      const box = element.getBoundingClientRect();
      return { x: event.clientX - box.left, y: event.clientY - box.top };
    };

    let pinchStartScale: number | null = null;
    let drag: { pointer: number; x: number; y: number } | null = null;

    // Without preventDefault the web view would try to magnify the whole window.
    const onGestureStart = (event: Event) => {
      event.preventDefault();
      pinchStartScale = zoom().scale;
    };
    const onGestureChange = (event: Event) => {
      event.preventDefault();
      const { frame } = latest.current;
      if (!frame || pinchStartScale === null) return;
      const gesture = event as GestureEvent;
      set(zoomAt(zoom(), pinchStartScale * gesture.scale, local(gesture), frame));
    };
    const onGestureEnd = (event: Event) => {
      event.preventDefault();
      pinchStartScale = null;
    };

    const onWheel = (event: WheelEvent) => {
      const { frame } = latest.current;
      if (!frame) return;
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE_HEIGHT : 1;
      if (event.ctrlKey) {
        event.preventDefault();
        // A pinch already being read as gesture events.
        if (pinchStartScale !== null) return;
        const factor = Math.exp(-event.deltaY * unit * WHEEL_ZOOM_RATE);
        set(zoomAt(zoom(), zoom().scale * factor, local(event), frame));
      } else if (isZoomed(zoom())) {
        event.preventDefault();
        set(panBy(zoom(), -event.deltaX * unit, -event.deltaY * unit, frame));
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      // ⌃-click opens the photo's menu.
      if (event.button !== 0 || event.ctrlKey || !isZoomed(zoom())) return;
      element.setPointerCapture(event.pointerId);
      drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
    };
    const onPointerMove = (event: PointerEvent) => {
      const { frame } = latest.current;
      if (!drag || drag.pointer !== event.pointerId || !frame) return;
      set(panBy(zoom(), event.clientX - drag.x, event.clientY - drag.y, frame));
      drag = { ...drag, x: event.clientX, y: event.clientY };
    };
    const onPointerUp = (event: PointerEvent) => {
      if (drag?.pointer === event.pointerId) drag = null;
    };

    const onDoubleClick = (event: MouseEvent) => {
      const { frame, actual } = latest.current;
      if (!frame) return;
      if (isZoomed(zoom())) return set(FIT);
      const scale = actual !== null && actual > 1 ? actual : DOUBLE_CLICK_SCALE;
      set(zoomAt(zoom(), scale, local(event), frame));
    };

    const listeners = [
      ["gesturestart", onGestureStart],
      ["gesturechange", onGestureChange],
      ["gestureend", onGestureEnd],
      ["wheel", onWheel],
      ["pointerdown", onPointerDown],
      ["pointermove", onPointerMove],
      ["pointerup", onPointerUp],
      ["pointercancel", onPointerUp],
      ["dblclick", onDoubleClick],
    ] as [string, EventListener][];
    // Not passive, so the default (page zoom, scrolling) can be stopped.
    for (const [type, listener] of listeners) element.addEventListener(type, listener, { passive: false });
    return () => {
      for (const [type, listener] of listeners) element.removeEventListener(type, listener);
    };
  }, [view]);
}
