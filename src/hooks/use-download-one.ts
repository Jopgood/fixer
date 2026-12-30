import { toast } from "sonner";

import { useDownloadOriginal } from "@/lib/api/assets";
import { reported } from "@/lib/query-client";

export function useDownloadOne() {
  const { mutateAsync, isPending } = useDownloadOriginal();

  return {
    download: (id: number) =>
      void mutateAsync(id)
        .then(() => toast.success("Original downloaded."))
        .catch(reported),
    downloading: isPending,
  };
}
