import { invoke } from "@tauri-apps/api/core";

export type Vault = { path: string; name: string; id: string };
export type Asset = {
  id: number; path: string; originalFilename: string; thumb: string | null; favorite: boolean;
  capturedAt: string | null; camera: string | null; lens: string | null;
  width: number | null; height: number | null;
  rollId: string | null; frameNo: number | null;
  shotDate: string | null; dateSource: "frame" | "roll" | "exif" | "unknown";
  setShotDate: string | null; setCamera: string | null; setLens: string | null;
  rating: number; title: string | null; tags: string[]; collections: string[];
  caption: string | null; suggestions: Suggestion[];
};
export type Suggestion = { kind: "tag" | "caption" | "place"; value: string; confidence: number; status: string; model: string; created: string };
export type AiSettings = { enabled: boolean; model: string; sendTags: boolean };
export type AiInfo = AiSettings & { hasKey: boolean; models: { id: string; label: string; perRoll: number }[] };
export type Collection = { id: string; name: string; kind: string; from: string; to: string; place: string };
export type Roll = {
  id: string; name: string; folder: string; stock: string; format: string; camera: string; lens: string;
  iso: number | null; push: number; shotFrom: string; shotTo: string; lab: string; developed: string;
  scanned: string; notes: string;
};
export type RollItem = Roll & { count: number };
export type Stock = { maker: string; name: string; kind: string; iso: number };
export type Gear = { maker: string; model: string; nickname: string };
export type Kit = { stocks: Stock[]; cameras: Gear[]; lenses: Gear[] };
export type ImportReport = {
  folder: string | null; imported: number; duplicates: number; videos: number; other: number; failed: string[];
};

export const recentVaults = () => invoke<string[]>("recent_vaults");
export const createVault = (path: string) => invoke<Vault>("create_vault", { path });
export const openVault = (path: string) => invoke<Vault>("open_vault", { path });
export const listAssets = () => invoke<Asset[]>("list_assets");
export const importFolder = (source: string) => invoke<ImportReport>("import_folder", { source });
export type Edit =
  | { kind: "rating"; value: number } | { kind: "favorite"; value: boolean } | { kind: "title"; value: string }
  | { kind: "caption"; value: string }
  | { kind: "addTags"; value: string[] } | { kind: "removeTags"; value: string[] }
  | { kind: "addToCollection"; value: string } | { kind: "removeFromCollection"; value: string };
export const editAssets = (ids: number[], edit: Edit) => invoke<void>("edit_assets", { ids, edit });
/** The same change, applied to the in-memory copy (mirrors `edit_assets` in lib.rs). */
export const applyEdit = (a: Asset, e: Edit): Asset => {
  switch (e.kind) {
    case "rating": return { ...a, rating: Math.max(0, Math.min(5, e.value)) };
    case "favorite": return { ...a, favorite: e.value };
    case "title": return { ...a, title: e.value.trim() || null };
    case "caption": return { ...a, caption: e.value.trim() || null };
    case "addTags": return { ...a, tags: [...new Set([...a.tags, ...e.value.map(tagPath).filter(Boolean)])] };
    case "removeTags": return { ...a, tags: a.tags.filter((t) => !e.value.includes(t)) };
    case "addToCollection": return a.collections.includes(e.value) ? a : { ...a, collections: [...a.collections, e.value] };
    case "removeFromCollection": return { ...a, collections: a.collections.filter((c) => c !== e.value) };
  }
};
/** ` Places | Boston ` → `Places|Boston`. */
export const tagPath = (t: string) => t.split("|").map((p) => p.trim()).filter(Boolean).join("|");
/** Accept or reject waiting suggestions: all of them, or one kind and value. */
export const reviewSuggestions = (ids: number[], accept: boolean, pick?: { kind: string; value: string }) =>
  invoke<void>("review_suggestions", { ids, accept, kind: pick?.kind ?? null, value: pick?.value ?? null });
/** The same review, applied to the in-memory copy (mirrors `Sidecar::accept` / `reject`). */
export const applyReview = (a: Asset, accept: boolean, pick?: { kind: string; value: string }): Asset => {
  const hit = (s: Suggestion) => !pick || (s.kind === pick.kind && s.value === pick.value);
  if (!accept) return { ...a, suggestions: a.suggestions.filter((s) => !hit(s)) };
  let x = { ...a, suggestions: a.suggestions.filter((s) => !hit(s)) };
  for (const s of a.suggestions.filter(hit)) {
    if (s.kind === "caption") x = { ...x, caption: s.value };
    else x = applyEdit(x, { kind: "addTags", value: [s.kind === "place" ? `Places|${s.value}` : s.value] });
  }
  return x;
};
export const listCollections = () => invoke<Collection[]>("list_collections");
export const saveCollection = (collection: Collection) => invoke<Collection>("save_collection", { collection });
export const COLLECTION_KINDS = ["shoot", "trip", "event", "project"];
export const preview = (id: number) => invoke<string>("preview", { id });
export const rebuildIndex = () => invoke<number>("rebuild_index");
export const listRolls = () => invoke<RollItem[]>("list_rolls");
export const updateRoll = (roll: Roll) => invoke<void>("update_roll", { roll });
export const updateFrame = (id: number, shotDate: string, camera: string, lens: string) =>
  invoke<void>("update_frame", { id, shotDate, camera, lens });
export const markFolderAsRoll = (folder: string) => invoke<number>("mark_folder_as_roll", { folder });
export const getKit = () => invoke<Kit>("get_kit");
export const saveKit = (kit: Kit) => invoke<void>("save_kit", { kit });

export const getAi = () => invoke<AiInfo>("get_ai");
export const saveAi = (settings: AiSettings) => invoke<void>("save_ai", { settings });
export type Estimate = { frames: number; dollars: number; model: string; blocked: string | null };
export type SuggestProgress = { done: number; total: number; id: number; suggestions: Suggestion[]; error: string | null };
export type SuggestReport = { done: number; failed: number; error: string | null; cancelled: boolean };
export const suggestEstimate = (ids: number[], again: boolean) => invoke<Estimate>("suggest_estimate", { ids, again });
export const suggest = (ids: number[], again: boolean) => invoke<SuggestReport>("suggest", { ids, again });
export const cancelSuggest = () => invoke<void>("cancel_suggest");
export const setApiKey = (key: string) => invoke<void>("set_api_key", { key });

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** `2026` → 2026, `2026-08` → Aug 2026, `2026-08-14` → 14 Aug 2026 (time dropped). */
export const fmtDate = (d: string | null | undefined) => {
  if (!d) return "";
  const [y, m, day] = d.slice(0, 10).split("-");
  return [day && String(+day), m && MONTHS[+m - 1], y].filter(Boolean).join(" ");
};
export const fmtRange = (from: string, to: string) =>
  to && to !== from ? `${fmtDate(from)} – ${fmtDate(to)}` : fmtDate(from);
export const stockName = (s: Stock) => [s.maker, s.name].filter(Boolean).join(" ");
export const gearName = (g: Gear) => g.nickname || [g.maker, g.model].filter(Boolean).join(" ");
