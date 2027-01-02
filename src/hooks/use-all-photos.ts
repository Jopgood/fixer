import { useNavigate } from "@tanstack/react-router";

import { useCurrentView } from "@/hooks/use-current-view";
import { useUi } from "@/stores/ui-store";

/** All photos as it was left; from All photos itself, with nothing filtered. */
export function useAllPhotos() {
  const navigate = useNavigate();
  const left = useUi((s) => s.allPhotosSearch);
  const search = useCurrentView()?.kind === "all" ? {} : left;

  return { search, open: () => void navigate({ to: "/photos", search }) };
}
