import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback } from "react";

import type { ReviewSearch } from "@/lib/review-search";

export function useReviewSearch() {
  const { view = "grid", decision } = useSearch({ strict: false });
  return { view, decision };
}

export function useUpdateReviewSearch() {
  const navigate = useNavigate();

  return useCallback(
    (patch: ReviewSearch) => navigate({ to: ".", search: (prev) => ({ ...prev, ...patch }), replace: true }),
    [navigate],
  );
}
