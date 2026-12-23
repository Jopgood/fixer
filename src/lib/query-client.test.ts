import { MutationObserver, onlineManager } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";

import { queryClient } from "@/lib/query-client";

afterEach(() => {
  onlineManager.setOnline(true);
  queryClient.clear();
});

it("loads and saves while the Mac is offline", async () => {
  onlineManager.setOnline(false);
  const load = vi.fn(async () => "photos");
  const save = vi.fn(async () => "saved");

  void queryClient.fetchQuery({ queryKey: ["offline"], queryFn: load });
  void new MutationObserver(queryClient, { mutationFn: save }).mutate();

  await vi.waitFor(() => {
    expect(load).toHaveBeenCalledOnce();
    expect(save).toHaveBeenCalledOnce();
  });
});
