/**
 * Zooming one photo in the loupe. Kept free of the screen's size so a shortcut
 * or the ⌘K menu can zoom without measuring anything: the screen is only
 * needed to turn a zoom into pixels, and to keep the photo on screen.
 */
export type Zoom = {
  /** Magnification over the fitted photo: 1 shows the whole photo. */
  scale: number;
  /** The point of the photo at the centre of the view, as fractions of its width and height. */
  x: number;
  y: number;
};

/** The view and the photo in it, in CSS pixels. */
export type Frame = {
  viewWidth: number;
  viewHeight: number;
  /** The photo's size when fitted to the view, at scale 1. */
  fitWidth: number;
  fitHeight: number;
};

export type Point = { x: number; y: number };

export const FIT: Zoom = { scale: 1, x: 0.5, y: 0.5 };
export const MAX_SCALE = 8;
/** Each press of zoom in or out. */
export const ZOOM_STEP = 1.5;

export const isZoomed = (zoom: Zoom) => zoom.scale > 1;

/** The fitted size of a `width` × `height` image in a view, as `object-fit: contain` draws it. */
export function fitFrame(viewWidth: number, viewHeight: number, width: number, height: number): Frame {
  const ratio = Math.min(viewWidth / width, viewHeight / height);
  return { viewWidth, viewHeight, fitWidth: width * ratio, fitHeight: height * ratio };
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
const clampScale = (scale: number) => clamp(scale, 1, MAX_SCALE);

/** One axis: centred while the photo is narrower than the view, otherwise no gap at either edge. */
function clampAxis(centre: number, view: number, photo: number): number {
  const half = view / photo / 2;
  return half >= 0.5 ? 0.5 : clamp(centre, half, 1 - half);
}

/** Keep the photo covering the view as far as it can. */
export function clampZoom(zoom: Zoom, frame: Frame): Zoom {
  const scale = clampScale(zoom.scale);
  return {
    scale,
    x: clampAxis(zoom.x, frame.viewWidth, frame.fitWidth * scale),
    y: clampAxis(zoom.y, frame.viewHeight, frame.fitHeight * scale),
  };
}

/** Zoom about the centre of the view; no frame needed, so shortcuts can use it. */
export function zoomBy(zoom: Zoom, factor: number): Zoom {
  const scale = clampScale(zoom.scale * factor);
  return scale === 1 ? FIT : { ...zoom, scale };
}

/** Zoom to `scale`, keeping the part of the photo under `point` (in view pixels) where it is. */
export function zoomAt(zoom: Zoom, scale: number, point: Point, frame: Frame): Zoom {
  const from = clampZoom(zoom, frame);
  const to = clampScale(scale);
  const dx = point.x - frame.viewWidth / 2;
  const dy = point.y - frame.viewHeight / 2;
  const underX = from.x + dx / (frame.fitWidth * from.scale);
  const underY = from.y + dy / (frame.fitHeight * from.scale);
  return clampZoom(
    { scale: to, x: underX - dx / (frame.fitWidth * to), y: underY - dy / (frame.fitHeight * to) },
    frame,
  );
}

/** Move the photo by `dx`, `dy` view pixels, as a drag or a two-finger scroll does. */
export function panBy(zoom: Zoom, dx: number, dy: number, frame: Frame): Zoom {
  const from = clampZoom(zoom, frame);
  return clampZoom(
    {
      ...from,
      x: from.x - dx / (frame.fitWidth * from.scale),
      y: from.y - dy / (frame.fitHeight * from.scale),
    },
    frame,
  );
}

/**
 * The CSS transform for the photo's box, which fills the view with the photo
 * drawn `object-contain` and scales about its centre.
 */
export function zoomTransform(zoom: Zoom, frame: Frame): string {
  const { scale, x, y } = clampZoom(zoom, frame);
  const tx = (0.5 - x) * frame.fitWidth * scale;
  const ty = (0.5 - y) * frame.fitHeight * scale;
  return `translate(${tx}px, ${ty}px) scale(${scale})`;
}

/**
 * The scale at which one pixel of the original fills one pixel of the screen,
 * given the original's long edge in pixels.
 */
export function actualScale(originalEdge: number, frame: Frame, pixelRatio: number): number {
  return originalEdge / pixelRatio / Math.max(frame.fitWidth, frame.fitHeight);
}

/**
 * Whether the screen now shows more pixels than the loaded image has, so a
 * larger copy would look sharper. `loadedEdge` and `originalEdge` are long edges.
 */
export function needsLargerImage(
  zoom: Zoom,
  frame: Frame,
  pixelRatio: number,
  loadedEdge: number,
  originalEdge: number,
): boolean {
  const shown = Math.max(frame.fitWidth, frame.fitHeight) * clampScale(zoom.scale) * pixelRatio;
  return originalEdge > loadedEdge && shown > loadedEdge;
}
