import { createStore } from "@tanstack/react-store";

import type { Vault } from "@/lib/api/vault";

/**
 * The vault this window has open. Client state, not a query: the backend
 * holds one open vault but has no command to ask which, so the front end
 * remembers what it opened.
 */
export const vaultStore = createStore({ vault: null as Vault | null }, ({ setState }) => ({
  open: (vault: Vault) => setState(() => ({ vault })),
  close: () => setState(() => ({ vault: null })),
}));
