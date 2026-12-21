import { toast } from "sonner";

import { useSyncVault } from "@/lib/api/library";
import { reported } from "@/lib/query-client";

export function useCheckVault() {
  const { mutateAsync } = useSyncVault();

  return () =>
    mutateAsync()
      .then(({ changed }) =>
        toast.success(
          changed
            ? `Updated ${changed.toLocaleString()} ${changed === 1 ? "item" : "items"} from the vault`
            : "Everything is up to date",
        ),
      )
      .catch(reported);
}
