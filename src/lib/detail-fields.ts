import { CaptionsIcon, type LucideIcon } from "lucide-react";

import type { Asset } from "@/lib/api/assets";
import { PROPERTY_LABELS } from "@/lib/filter-properties";
import { sharedFact } from "@/lib/photo-facts";
import { placeOf } from "@/lib/tags";

/** The detail panel's fields that show only once a photo has a value for them, in panel order. */
export const DETAIL_FIELDS = [
  "caption",
  "place",
  "collections",
  "shotDate",
  "camera",
  "lens",
  "stock",
] as const;
export type DetailField = (typeof DETAIL_FIELDS)[number];

export const DETAIL_FIELD_LABELS: Record<DetailField, { label: string; Icon: LucideIcon }> = {
  caption: { label: "Caption", Icon: CaptionsIcon },
  place: PROPERTY_LABELS.place,
  collections: PROPERTY_LABELS.collection,
  shotDate: PROPERTY_LABELS.date,
  camera: PROPERTY_LABELS.camera,
  lens: PROPERTY_LABELS.lens,
  stock: PROPERTY_LABELS.stock,
};

/** Whether a photo has a value for a field, its own or its file's. */
export function hasDetail(asset: Asset, field: DetailField): boolean {
  switch (field) {
    case "caption":
      return !!asset.caption;
    case "place":
      return placeOf(asset.tags) !== "";
    case "collections":
      return asset.collections.length > 0;
    default: {
      const { value, fallback } = sharedFact([asset], field);
      return !!(value || fallback);
    }
  }
}
