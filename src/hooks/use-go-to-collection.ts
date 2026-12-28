import { useNavigate } from "@tanstack/react-router";

import type { Collection } from "@/lib/api/collections";
import type { Command } from "@/lib/commands";

export function useGoToCollection() {
  const navigate = useNavigate();

  return ({ id, name }: Collection): Command => ({
    label: `Go to collection ${name}`,
    run: () => void navigate({ to: "/collections/$collectionId", params: { collectionId: id } }),
  });
}
