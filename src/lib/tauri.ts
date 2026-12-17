import { convertFileSrc } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open } from "@tauri-apps/plugin-dialog";

/**
 * Run a command while listening for the progress events it emits.
 *
 * The listener is registered before the command starts and removed when it
 * ends, however it ends, so no event is missed and no listener outlives it.
 */
export async function withEvents<TResult, TPayload>(
  event: string,
  onEvent: (payload: TPayload) => void,
  task: () => Promise<TResult>,
): Promise<TResult> {
  const unlisten = await listen<TPayload>(event, (e) => onEvent(e.payload));
  try {
    return await task();
  } finally {
    unlisten();
  }
}

/** The macOS folder picker. Null when the person cancels. */
export async function pickFolder(title: string): Promise<string | null> {
  const folder = await open({ directory: true, title });
  return typeof folder === "string" ? folder : null;
}

/** A file on disk (a thumbnail or preview) as a URL the page can load. */
export function fileSrc(path: string): string {
  return convertFileSrc(path);
}

export function setFullscreen(on: boolean): Promise<void> {
  // Not worth an error toast if the window refuses; the slideshow works either way.
  return getCurrentWindow()
    .setFullscreen(on)
    .catch(() => {});
}
