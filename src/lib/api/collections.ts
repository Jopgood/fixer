import { invoke } from "@tauri-apps/api/core";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";

/** A hand-picked group, stored in `.fixer/collections` (mirrors `collection::Collection`). */
export type Collection = {
  /** Empty for a collection not saved yet; the backend assigns one. */
  id: string;
  name: string;
  kind: string;
  from: string;
  to: string;
};

export const COLLECTION_KINDS = ["shoot", "trip", "event", "project"];

export const collectionsQueryOptions = queryOptions({
  queryKey: ["collections"],
  queryFn: () => invoke<Collection[]>("list_collections"),
});

export function useCollections() {
  return useSuspenseQuery(collectionsQueryOptions).data;
}

/** Create (empty id) or update a collection. Resolves to the saved one. */
export function useSaveCollection() {
  const queryClient = useQueryClient();

  return useMutation({
    scope: { id: "save-collection" },
    mutationFn: (collection: Collection) => invoke<Collection>("save_collection", { collection }),
    onSuccess: () => queryClient.invalidateQueries(collectionsQueryOptions),
  });
}
