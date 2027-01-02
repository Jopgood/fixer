import { useCollections } from "@/lib/api/collections";
import { useLibraryBusy } from "@/lib/api/library";
import { useSources } from "@/lib/api/sources";
import { revealInFinder, revealInVault } from "@/lib/api/vault";
import type { Command } from "@/lib/commands";
import { copyable, linkedSource, originalState } from "@/lib/originals";
import { reported } from "@/lib/query-client";
import { recentFirst } from "@/lib/recent-collections";
import { SHORTCUTS } from "@/lib/shortcuts";
import { useRecentCollections } from "@/stores/recent-collections-store";
import { uiStore, useUi } from "@/stores/ui-store";

import { useCopyLinks } from "@/hooks/use-copy-links";
import { useEditTargets } from "@/hooks/use-edit-targets";
import { useNewCollection } from "@/hooks/use-new-collection";
import { useSelectionActions } from "@/hooks/use-selection-actions";
import { useSuggestFlow } from "@/hooks/use-suggest-flow";
import { useViewAssets } from "@/hooks/use-view-assets";

/** What can be done to the selected photos beyond the single keys, for ⌘K and the photo menu. */
export function useSelectionCommands() {
  const { view } = useViewAssets();
  const { focused, many, targets, ids } = useEditTargets();
  const collections = useCollections();
  const recent = useRecentCollections();
  const sources = useSources();
  const { edit } = useSelectionActions();
  const newCollection = useNewCollection();
  const suggest = useSuggestFlow();
  const copyLinks = useCopyLinks();
  const busy = useLibraryBusy();
  const loupe = useUi((s) => s.loupe);

  const selected = focused !== null;
  const thisOne = many ? "selection" : "this photo";
  const toCopy = copyable(targets, sources);
  const openCollection =
    view?.kind === "collection" ? collections.find((c) => c.id === view.collectionId) : undefined;

  return {
    backToGrid: {
      label: "Back to grid",
      shortcut: SHORTCUTS.back,
      run: () => uiStore.actions.setLoupe(false),
      enabled: selected && loupe,
    },
    /** One for each collection that some of them aren't in yet, the last one added to first. */
    addTo: recentFirst(collections, recent)
      .filter((collection) => !targets.every((asset) => asset.collections.includes(collection.id)))
      .map((collection) => ({
        name: collection.name,
        run: () => edit({ kind: "addToCollection", value: collection.id }),
      })),
    addToNew: {
      label: "Add to a new collection…",
      run: () => void newCollection(ids),
      enabled: selected,
    },
    removeFromOpen: {
      label: `Remove from ${openCollection?.name}`,
      run: () => {
        if (openCollection) edit({ kind: "removeFromCollection", value: openCollection.id });
      },
      enabled: selected && openCollection !== undefined,
    },
    suggest: {
      label: `Suggest tags for ${thisOne}`,
      run: () => void suggest.ask(ids),
      enabled: ids.length > 0,
    },
    suggestAgain: {
      label: `Suggest again for ${thisOne}`,
      run: () => void suggest.ask(ids, true),
      enabled: ids.length > 0,
    },
    copyIntoVault: {
      label:
        many && toCopy.length < targets.length
          ? `Copy ${toCopy.length.toLocaleString()} into the vault`
          : !many && toCopy[0]?.link?.original === "onlineOnly"
            ? "Download and copy into the vault"
            : "Copy into the vault",
      run: () => void copyLinks.ask({ photos: toCopy.map(({ id }) => id) }),
      enabled: toCopy.length > 0 && !busy,
    },
    reveal: {
      label: "Reveal in Finder",
      run: () => {
        if (!focused) return;
        const source = linkedSource(focused, sources);
        const { link } = focused;
        void (
          link && source ? revealInFinder(`${source.path}/${link.path}`) : revealInVault(focused.path)
        ).catch(reported);
      },
      enabled: selected && !many && !["offline", "missing"].includes(originalState(focused, sources)),
    },
  } satisfies Record<string, Command | { name: string; run: () => void }[]>;
}
