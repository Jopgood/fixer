import { useEffect } from "react";

import { setFullscreen } from "@/lib/tauri";

/** The window is full screen for as long as the calling component is mounted. */
export function useFullscreen() {
  useEffect(() => {
    void setFullscreen(true);
    return () => void setFullscreen(false);
  }, []);
}
