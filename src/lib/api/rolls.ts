import { invoke } from "@tauri-apps/api/core";
import {
  queryOptions,
  useMutation,
  useQueryClient,
  useSuspenseQuery,
  type QueryClient,
} from "@tanstack/react-query";

import { PHOTO_EDITS, assetsQueryOptions } from "@/lib/api/assets";

/** A roll of film the person made from imported folders (mirrors `roll::Roll`). */
export type Roll = {
  id: string;
  name: string;
  folder: string;
  stock: string;
  format: string;
  camera: string;
  lens: string;
  /** The speed it was rated at; null means box speed. */
  iso: number | null;
  push: number;
  shotFrom: string;
  shotTo: string;
  lab: string;
  developed: string;
  scanned: string;
  notes: string;
};

export type RollWithCount = Roll & { count: number };

export const rollsQueryOptions = queryOptions({
  queryKey: ["rolls"],
  queryFn: () => invoke<RollWithCount[]>("list_rolls"),
});

export function useRolls() {
  return useSuspenseQuery(rollsQueryOptions).data;
}

/** Frames inherit from their roll, so a roll's photos change with it. */
export function invalidateRolls(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries(rollsQueryOptions),
    queryClient.invalidateQueries(assetsQueryOptions),
  ]);
}

export function useUpdateRoll() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: PHOTO_EDITS,
    // One at a time, so the last edit is the one that stays.
    scope: { id: "update-roll" },
    mutationFn: (roll: Roll) => invoke<void>("update_roll", { roll }),
    onSuccess: () => invalidateRolls(queryClient),
  });
}

/** What one frame says for itself. An empty string falls back to the roll. */
export function useUpdateFrame() {
  const queryClient = useQueryClient();

  return useMutation({
    scope: { id: "update-frame" },
    mutationFn: (frame: { id: number; shotDate: string; camera: string; lens: string }) =>
      invoke<void>("update_frame", frame),
    onSuccess: () => queryClient.invalidateQueries(assetsQueryOptions),
  });
}
