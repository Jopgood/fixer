import type { Asset, Suggestion } from "@/lib/api/assets";
import type { RollWithCount } from "@/lib/api/rolls";

/** A plain digital photo; pass only what a test cares about. */
export function makeAsset(overrides: Partial<Asset> = {}): Asset {
  const id = overrides.id ?? 1;
  return {
    id,
    path: `2026/2026-10-19 Press night/DSC_${id}.ARW`,
    originalFilename: `DSC_${id}.ARW`,
    thumb: null,
    favorite: false,
    capturedAt: null,
    camera: null,
    lens: null,
    width: null,
    height: null,
    rollId: null,
    frameNo: null,
    shotDate: null,
    dateSource: "unknown",
    setShotDate: null,
    setCamera: null,
    setLens: null,
    rating: 0,
    title: null,
    tags: [],
    collections: [],
    caption: null,
    suggestions: [],
    ...overrides,
  };
}

export function makeSuggestion(kind: Suggestion["kind"], value: string): Suggestion {
  return { kind, value, confidence: 0.9, status: "pending", model: "test", created: "2026-10-20T10:00:00Z" };
}

export function makeRoll(overrides: Partial<RollWithCount> = {}): RollWithCount {
  return {
    id: "r1",
    name: "00022673",
    folder: "2026/2026-10-19 Press night",
    stock: "",
    format: "",
    camera: "",
    lens: "",
    iso: null,
    push: 0,
    shotFrom: "",
    shotTo: "",
    lab: "",
    developed: "",
    scanned: "",
    notes: "",
    count: 0,
    ...overrides,
  };
}
