import { listen } from "@tauri-apps/api/event";
import { useEffect, useEffectEvent } from "react";

/** Run `handler` whenever the backend emits `event`, for as long as the component lives. */
export function useTauriEvent<T>(event: string, handler: (payload: T) => void) {
  const onEvent = useEffectEvent(handler);

  useEffect(() => {
    // `listen` resolves later; if the component has gone by then, stop at once.
    let unlisten: (() => void) | undefined;
    let unmounted = false;
    void listen<T>(event, (e) => onEvent(e.payload)).then((stop) => {
      if (unmounted) stop();
      else unlisten = stop;
    });
    return () => {
      unmounted = true;
      unlisten?.();
    };
  }, [event]);
}
