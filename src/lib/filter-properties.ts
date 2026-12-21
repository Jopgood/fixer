import {
  ApertureIcon,
  CalendarIcon,
  CameraIcon,
  FilmIcon,
  FolderIcon,
  LayersIcon,
  MapPinIcon,
  StarIcon,
  TagIcon,
  type LucideIcon,
} from "lucide-react";

import type { FilterProperty } from "@/lib/filters";

export const PROPERTY_LABELS: Record<FilterProperty, { label: string; Icon: LucideIcon }> = {
  tag: { label: "Tag", Icon: TagIcon },
  place: { label: "Place", Icon: MapPinIcon },
  collection: { label: "Collection", Icon: FolderIcon },
  rating: { label: "Rating", Icon: StarIcon },
  date: { label: "Shot date", Icon: CalendarIcon },
  stock: { label: "Film stock", Icon: FilmIcon },
  camera: { label: "Camera", Icon: CameraIcon },
  lens: { label: "Lens", Icon: ApertureIcon },
  roll: { label: "Roll", Icon: LayersIcon },
};

/** The menu's two halves: about the photo, then about the gear. */
export const GEAR_PROPERTIES: readonly FilterProperty[] = ["stock", "camera", "lens", "roll"];
