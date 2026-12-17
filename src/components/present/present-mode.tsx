import { HotkeysProvider } from "@tanstack/react-hotkeys";

import { PresentSlideshow } from "@/components/present/present-slideshow";
import { useAssets } from "@/lib/api/assets";
import { useUi } from "@/stores/ui-store";

/**
 * ⌘P: a full-screen slideshow over everything else. Its scope is exclusive,
 * so the library's shortcuts are quiet until it closes.
 */
export function PresentMode() {
  const presenting = useUi((s) => s.presenting);
  const assets = useAssets();
  if (!presenting) return null;

  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  const list = presenting.ids.flatMap((id) => byId.get(id) ?? []);
  if (!list.length) return null;

  return (
    <HotkeysProvider scope="present" exclusive>
      <PresentSlideshow assets={list} startIndex={presenting.startIndex} />
    </HotkeysProvider>
  );
}
