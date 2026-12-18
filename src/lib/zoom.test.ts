import { describe, expect, it } from "vitest";

import {
  actualScale,
  clampZoom,
  FIT,
  fitFrame,
  MAX_SCALE,
  needsLargerImage,
  panBy,
  zoomAt,
  zoomBy,
  zoomTransform,
} from "@/lib/zoom";

// A 3:2 landscape photo in a 1000 × 800 view: fitted to 1000 × 666.67.
const frame = fitFrame(1000, 800, 6000, 4000);

describe("fitFrame", () => {
  it("fits by the tighter side, as object-contain does", () => {
    expect(frame.fitWidth).toBe(1000);
    expect(frame.fitHeight).toBeCloseTo(666.67, 2);
    const portrait = fitFrame(1000, 800, 4000, 6000);
    expect(portrait.fitHeight).toBe(800);
    expect(portrait.fitWidth).toBeCloseTo(533.33, 2);
  });
});

describe("zoomBy", () => {
  it("keeps the scale between fit and the maximum", () => {
    expect(zoomBy(FIT, 0.5)).toEqual(FIT);
    expect(zoomBy(FIT, 100).scale).toBe(MAX_SCALE);
  });

  it("recentres when zooming all the way out", () => {
    expect(zoomBy({ scale: 2, x: 0.3, y: 0.7 }, 0.25)).toEqual(FIT);
  });
});

describe("zoomAt", () => {
  it("keeps the point under the fingers still", () => {
    const point = { x: 800, y: 300 };
    const zoomed = zoomAt(FIT, 2, point, frame);
    // The photo point under (800, 300) at fit is (0.8, 0.35); at 2× it must still be there.
    const underX = zoomed.x + (point.x - 500) / (frame.fitWidth * zoomed.scale);
    const underY = zoomed.y + (point.y - 400) / (frame.fitHeight * zoomed.scale);
    expect(underX).toBeCloseTo(0.8);
    expect(underY).toBeCloseTo(0.35);
  });

  it("never pulls an edge of the photo into the view", () => {
    // At 2× the photo is 2000 × 1333 in a 1000 × 800 view, so the view's centre can
    // reach no further right than 0.75 of its width, nor further down than 0.7 of its height.
    const corner = zoomAt(FIT, 2, { x: 1000, y: 800 }, frame);
    expect(corner.x).toBe(0.75);
    expect(corner.y).toBeCloseTo(0.7);
  });
});

describe("clampZoom", () => {
  it("centres an axis while the photo is smaller than the view along it", () => {
    // At 1.1× the photo is 1100 × 733 in a 1000 × 800 view: it can move sideways a little,
    // but it is still letterboxed top and bottom, so it stays centred that way.
    const clamped = clampZoom({ scale: 1.1, x: 0.9, y: 0.9 }, frame);
    expect(clamped.x).toBeCloseTo(1 - 1000 / 1100 / 2);
    expect(clamped.y).toBe(0.5);
  });
});

describe("panBy", () => {
  it("moves against the drag and stops at the edges", () => {
    const zoomed = { scale: 2, x: 0.5, y: 0.5 };
    expect(panBy(zoomed, -100, 0, frame).x).toBeCloseTo(0.55);
    expect(panBy(zoomed, 5000, 0, frame).x).toBe(0.25);
  });

  it("does nothing at fit", () => {
    expect(panBy(FIT, 200, 200, frame)).toEqual(FIT);
  });
});

describe("zoomTransform", () => {
  it("is the identity at fit", () => {
    expect(zoomTransform(FIT, frame)).toBe("translate(0px, 0px) scale(1)");
  });

  it("moves the chosen point to the centre", () => {
    expect(zoomTransform({ scale: 2, x: 0.75, y: 0.5 }, frame)).toBe("translate(-500px, 0px) scale(2)");
  });
});

describe("actualScale", () => {
  it("is one original pixel per device pixel", () => {
    // 6000 px over 1000 CSS px at 2× device pixels.
    expect(actualScale(6000, frame, 2)).toBe(3);
  });
});

describe("needsLargerImage", () => {
  it("asks once the screen shows more pixels than the image has", () => {
    // Fitted at 1000 CSS px on a 2× screen is 2000 device px: a 2560 preview is enough.
    expect(needsLargerImage(FIT, frame, 2, 2560, 6000)).toBe(false);
    expect(needsLargerImage({ scale: 1.5, x: 0.5, y: 0.5 }, frame, 2, 2560, 6000)).toBe(true);
  });

  it("never asks when the original is no bigger than what's loaded", () => {
    expect(needsLargerImage({ scale: 4, x: 0.5, y: 0.5 }, frame, 2, 2560, 2560)).toBe(false);
  });
});
