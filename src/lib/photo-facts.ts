import type { Asset } from "@/lib/api/assets";

/** What a file can say for itself and a person can say better. A file never knows its film stock. */
export type PhotoFact = "shotDate" | "camera" | "lens" | "stock";

/** Empty for a scan: its file says when it was scanned, not shot. */
function fileDate({ stock, dateSource, capturedAt }: Asset): string {
  return stock || dateSource === "unknown" ? "" : (capturedAt ?? "");
}

function sources(asset: Asset, fact: PhotoFact): { set: string; file: string } {
  switch (fact) {
    case "shotDate":
      return { set: asset.setShotDate ?? "", file: fileDate(asset) };
    case "camera":
      return { set: asset.setCamera ?? "", file: asset.camera ?? "" };
    case "lens":
      return { set: asset.setLens ?? "", file: asset.lens ?? "" };
    case "stock":
      return { set: asset.stock ?? "", file: "" };
  }
}

export type SharedFact = {
  /** What a person set, when it's the same on every photo. */
  value: string;
  /** What applies while `value` is empty, when it's the same for every photo. */
  fallback: string;
  /** The photos differ. */
  mixed: boolean;
  /** Clearing it would bring back what a file says. */
  overridesFile: boolean;
};

/** One fact across all of `assets`, as a field for editing it on every one shows it. */
export function sharedFact(assets: Asset[], fact: PhotoFact): SharedFact {
  const all = assets.map((asset) => sources(asset, fact));
  const [first = { set: "", file: "" }] = all;
  const applies = first.set || first.file;
  const mixed = all.some(({ set, file }) => (set || file) !== applies);
  const value = all.every(({ set }) => set === first.set) ? first.set : "";
  return {
    value,
    fallback: mixed || value ? "" : applies,
    mixed,
    overridesFile: all.some(({ set, file }) => set !== "" && file !== ""),
  };
}
