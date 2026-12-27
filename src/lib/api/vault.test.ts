import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";

import { reloadVault } from "@/lib/api/vault";

it("reloads the vault without checking for an update", async () => {
  const queryClient = new QueryClient();
  const readPhotos = vi.fn(() => "photos");
  const checkForUpdate = vi.fn(() => "update");
  const options = { staleTime: Infinity };
  const stops = [
    new QueryObserver(queryClient, { ...options, queryKey: ["assets"], queryFn: readPhotos }),
    new QueryObserver(queryClient, {
      ...options,
      queryKey: ["update-check"],
      queryFn: checkForUpdate,
      meta: { appWide: true },
    }),
  ].map((observer) => observer.subscribe(() => {}));
  await vi.waitFor(() => expect(queryClient.isFetching()).toBe(0));

  await reloadVault(queryClient);

  expect(readPhotos).toHaveBeenCalledTimes(2);
  expect(checkForUpdate).toHaveBeenCalledTimes(1);
  stops.forEach((stop) => stop());
});
