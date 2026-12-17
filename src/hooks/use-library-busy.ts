import { useIsMutating } from "@tanstack/react-query";

/** An import, rebuild or roll-making is running: other library work waits. */
export function useLibraryBusy(): boolean {
  return useIsMutating({ mutationKey: ["library"] }) > 0;
}
