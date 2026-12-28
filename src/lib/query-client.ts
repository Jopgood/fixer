import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

/** Tauri rejects with the Rust error's message as a plain string. */
export function describeError(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

/**
 * One place for errors: any failed read or write shows as a toast, so no
 * component has to catch and report its own.
 *
 * Data never goes stale on its own: each of the app's commands updates or
 * invalidates what it touched, and `useVaultSync` reloads after outside edits.
 */
export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => {
      // A query with a fallback (a preview falls back to the thumbnail) opts out.
      if (!query.meta?.quiet) toast.error(describeError(error));
    },
  }),
  mutationCache: new MutationCache({ onError: (error) => toast.error(describeError(error)) }),
  // Commands run on this Mac, so being offline must never hold one back.
  defaultOptions: {
    queries: {
      networkMode: "always",
      staleTime: Infinity,
      retry: false,
      refetchOnWindowFocus: false,
    },
    mutations: { networkMode: "always", retry: false },
  },
});

/**
 * For `mutateAsync(...).catch(reported)`: the cache above has already shown
 * the error, and this stops it surfacing again as an unhandled rejection.
 */
export function reported() {}
