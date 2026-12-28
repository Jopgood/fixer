import { createElement } from "react";
import { toast } from "sonner";

import { ProgressToast } from "@/components/ui/progress-toast";
import type { Progress } from "@/lib/api/library";

/** Turning on smart search: one toast for the download, then one for the first look through the library. */
export const SMART_SEARCH_TOASTS = { download: "smart-search-download", photos: "smart-search-photos" };

type ProgressStep = { label: string; state: "done" | "active" | "pending"; detail?: string };

/**
 * A job in stages shows either one toast per stage (`detail`, handed on with
 * `nextProgressToast`) or one toast that lists every stage (`steps`).
 * `progress` fills the bar along its top edge; leave it out while the size
 * of the job isn't known yet.
 */
export type ProgressToastProps = {
  title: string;
  detail?: string;
  progress?: Progress | null;
  steps?: ProgressStep[];
  action?: { label: string; onClick: () => void; disabled?: boolean };
};

/** Shows the toast, or updates it in place if `id` is already showing. */
export function showProgressToast(id: string, props: ProgressToastProps) {
  toast.custom(() => createElement(ProgressToast, { id, ...props }), { id, duration: Infinity });
}

/** False once the person has closed it, so later stages stay quiet. */
export function isToastShowing(id: string) {
  return toast.getToasts().some((t) => t.id === id);
}

/** Replaces toast `from` with a new one for the next stage, unless `from` was closed. */
export function nextProgressToast(from: string, to: string, props: ProgressToastProps) {
  if (!isToastShowing(from)) return;
  toast.dismiss(from);
  showProgressToast(to, props);
}

/** Replaces toast `id` with a success toast, unless it was closed. */
export function finishProgressToast(id: string, title: string, description?: string) {
  if (!isToastShowing(id)) return;
  toast.dismiss(id);
  toast.success(title, { description });
}
