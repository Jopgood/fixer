import { useAssets } from "@/lib/api/assets";
import type { Roll } from "@/lib/api/rolls";
import { revealInVault } from "@/lib/api/vault";
import type { Command } from "@/lib/commands";
import { reported } from "@/lib/query-client";
import { selectViewAssets } from "@/lib/views";

import { useOpenNamed } from "@/hooks/use-open-named";
import { useSuggestFlow } from "@/hooks/use-suggest-flow";

export function useRollCommands() {
  const assets = useAssets();
  const openNamed = useOpenNamed();
  const suggest = useSuggestFlow();

  return (roll: Roll) =>
    ({
      rename: { label: "Rename…", run: () => void openNamed.roll(roll.id) },
      suggest: {
        label: "Suggest tags for this roll",
        run: () =>
          void suggest.ask(
            selectViewAssets(assets, { kind: "roll", rollId: roll.id }).map((asset) => asset.id),
          ),
      },
      reveal: {
        label: "Reveal in Finder",
        run: () => void revealInVault(roll.folder).catch(reported),
      },
    }) satisfies Record<string, Command>;
}
