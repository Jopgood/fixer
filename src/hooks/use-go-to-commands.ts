import { useNavigate } from "@tanstack/react-router";

import type { Collection } from "@/lib/api/collections";
import type { Roll } from "@/lib/api/rolls";
import type { Command } from "@/lib/commands";

export function useGoToCommands() {
  const navigate = useNavigate();

  return {
    roll: (roll: Roll): Command => ({
      label: `Go to roll ${roll.name}`,
      run: () => void navigate({ to: "/rolls/$rollId", params: { rollId: roll.id } }),
    }),
    collection: (collection: Collection): Command => ({
      label: `Go to collection ${collection.name}`,
      run: () => void navigate({ to: "/collections/$collectionId", params: { collectionId: collection.id } }),
    }),
  };
}
