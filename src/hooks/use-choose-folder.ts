import { useNavigate } from "@tanstack/react-router";

import { pickFolder } from "@/lib/tauri";

/** Pick a folder and open the import screen on it. */
export function useChooseFolder() {
  const navigate = useNavigate();

  return async () => {
    const path = await pickFolder("Choose a folder of photos to import").catch(() => null);
    if (path) await navigate({ to: "/import", search: { path } });
  };
}
