import { invoke } from "@tauri-apps/api/core";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";

import type { SidebarOrder } from "@/lib/sidebar-order";

export const sidebarOrderQueryOptions = queryOptions({
  queryKey: ["sidebar-order"],
  queryFn: () => invoke<SidebarOrder>("get_sidebar_order"),
});

export function useSavedSidebarOrder() {
  return useSuspenseQuery(sidebarOrderQueryOptions).data;
}

/** Change the saved order. The cache changes before this returns, so a dropped row never jumps back. */
export function useChangeSidebarOrder() {
  const queryClient = useQueryClient();
  const { mutate } = useMutation({
    scope: { id: "save-sidebar-order" },
    mutationFn: (order: SidebarOrder) => invoke<void>("save_sidebar_order", { order }),
    onError: () => queryClient.invalidateQueries(sidebarOrderQueryOptions),
  });

  return (change: (order: SidebarOrder) => SidebarOrder) => {
    const order = queryClient.setQueryData(
      sidebarOrderQueryOptions.queryKey,
      (saved) => saved && change(saved),
    );
    if (order) mutate(order);
  };
}

/** A tap from a Force Touch trackpad. Only a nicety, so a failure is ignored. */
export function tapTrackpad() {
  invoke<void>("tap_trackpad").catch(() => {});
}
