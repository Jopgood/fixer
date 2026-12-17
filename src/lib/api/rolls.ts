import { invoke } from "@tauri-apps/api/core";
import {
  queryOptions,
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";

import { assetsQueryOptions } from "@/lib/api/assets";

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

/** A frame inherits stock, camera, lens and dates, so its photos change too. */
export function useUpdateRoll() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (roll: Roll) => invoke<void>("update_roll", { roll }),
    onSuccess: () => {
      void queryClient.invalidateQueries(rollsQueryOptions);
      void queryClient.invalidateQueries(assetsQueryOptions);
    },
  });
}

/** What one frame says for itself. An empty string falls back to the roll. */
export function useUpdateFrame() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (frame: { id: number; shotDate: string; camera: string; lens: string }) =>
      invoke<void>("update_frame", frame),
    onSuccess: () => queryClient.invalidateQueries(assetsQueryOptions),
  });
}

/** Make a roll of each folder of an import. Resolves to how many were made. */
export function useMarkFolderAsRoll() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ["library", "mark-roll"],
    mutationFn: (folder: string) => invoke<number>("mark_folder_as_roll", { folder }),
    onSuccess: () => {
      void queryClient.invalidateQueries(rollsQueryOptions);
      void queryClient.invalidateQueries(assetsQueryOptions);
    },
  });
}
