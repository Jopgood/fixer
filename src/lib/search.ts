import type { Asset } from "@/lib/api/assets";
import { filterFacts, onOrAfter, onOrBefore, type RollsById } from "@/lib/filters";
import { placeOf } from "@/lib/tags";

const KEYS = ["stock", "camera", "tag", "place", "rating", "from", "to"] as const;
type Key = (typeof KEYS)[number];
type Token = { key: Key; value: string };

export type Query = { tokens: Token[]; words: string };

/** Smart search's score for each photo it has seen, by id. */
export type Scores = ReadonlyMap<number, number>;

/** ponytail: fixed cut-offs for CLIP's cosine scores; tune if results feel too loose or too strict. */
const SMART_MIN = 0.22;
const SMART_SPREAD = 0.05;

/** `stock:portra400 camera:"Nikon FM2" red door` → two tokens and the words `red door`. */
export function parseQuery(q: string): Query {
  const tokens: Token[] = [];
  const words: string[] = [];
  for (const [, key, quoted, bare, word] of q.matchAll(/(\w+):(?:"([^"]*)"?|(\S*))|(\S+)/g)) {
    const value = (quoted ?? bare ?? "").trim();
    if (key && (KEYS as readonly string[]).includes(key.toLowerCase())) {
      if (value) tokens.push({ key: key.toLowerCase() as Key, value });
    } else {
      words.push(word ?? `${key}:${value}`);
    }
  }
  return { tokens, words: words.join(" ") };
}

/** Lower case, letters and digits only, so `portra400` finds `Kodak Portra 400`. */
const loose = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

function matchesToken(asset: Asset, { key, value }: Token, rolls: RollsById) {
  const facts = filterFacts(asset, rolls);
  const has = (text: string) => loose(text).includes(loose(value));
  switch (key) {
    case "stock":
      return has(facts.stock);
    case "camera":
      return has(facts.camera);
    case "tag":
      return asset.tags.some(has);
    case "place":
      return has(placeOf(asset.tags));
    case "rating":
      return asset.rating >= Number(value);
    case "from":
      return onOrAfter(facts.date, value);
    case "to":
      return onOrBefore(facts.date, value);
  }
}

/** Every word appears somewhere in the photo's name, title, caption, tags, stock or camera. */
function matchesWords(asset: Asset, words: string, rolls: RollsById) {
  const facts = filterFacts(asset, rolls);
  const text = [asset.originalFilename, asset.title, asset.caption, facts.stock, facts.camera, ...asset.tags]
    .join(" ")
    .replaceAll("|", " ")
    .toLowerCase();
  return words
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}

/**
 * Tokens narrow; words then find photos by their text. With smart search's
 * scores, photos that only look like the words join in, best first.
 */
export function applySearch(assets: Asset[], query: Query, rolls: RollsById, scores?: Scores): Asset[] {
  const narrowed = assets.filter((asset) => query.tokens.every((token) => matchesToken(asset, token, rolls)));
  if (!query.words) return narrowed;
  const byText = narrowed.filter((asset) => matchesWords(asset, query.words, rolls));
  if (!scores?.size) return byText;

  const score = (asset: Asset) => scores.get(asset.id) ?? 0;
  const best = narrowed.reduce((most, asset) => Math.max(most, score(asset)), 0);
  const cutoff = Math.max(SMART_MIN, best - SMART_SPREAD);
  const text = new Set(byText);
  const byLook = narrowed.filter((asset) => !text.has(asset) && score(asset) >= cutoff);
  const bestFirst = (a: Asset, b: Asset) => score(b) - score(a);
  return [...byText.sort(bestFirst), ...byLook.sort(bestFirst)];
}
