import { toast } from "sonner";

const showing = new Set<string | number>();

/** For a toast whose button acts on the open vault, so that it can't act on the next one. */
export function closeWithVault(id: string | number) {
  showing.add(id);
}

export function dismissVaultToasts() {
  for (const id of showing) toast.dismiss(id);
  showing.clear();
}
