import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

/** Tauri rejects with the Rust error's message as a plain string. */
function describe(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

/**
 * One place for errors: any failed read or write shows as a toast, so no
 * component has to catch and report its own.
 *
 * Data never goes stale on its own: the index only changes through this app's
 * own commands, and each one updates or invalidates what it touched. That
 * changes once the vault is watched for outside edits (milestone 6).
 */
export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => {
      // A query with a fallback (a preview falls back to the thumbnail) opts out.
      if (!query.meta?.quiet) toast.error(describe(error));
    },
  }),
  mutationCache: new MutationCache({ onError: (error) => toast.error(describe(error)) }),
  defaultOptions: {
    queries: {
      staleTime: Infinity,
      retry: false,
      refetchOnWindowFocus: false,
    },
    mutations: { retry: false },
  },
});

/**
 * For `mutateAsync(...).catch(reported)`: the cache above has already shown
 * the error, and this stops it surfacing again as an unhandled rejection.
 */
export function reported() {}
