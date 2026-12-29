import { useState } from "react";

import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Progress } from "@/components/ui/progress";
import { useTauriEvent } from "@/hooks/use-tauri-event";
import type { Progress as Looked } from "@/lib/api/library";
import { pluralize } from "@/lib/format";

/** Blank until there's progress to show: photos looked at before are grouped in a moment. */
export function SimilarLoading() {
  const [looked, setLooked] = useState<Looked | null>(null);
  useTauriEvent("similar-progress", setLooked);

  return (
    <Empty>
      {looked && (
        <EmptyHeader>
          <EmptyTitle>Looking for similar photos</EmptyTitle>
          <EmptyDescription className="tabular-nums">
            {looked.done.toLocaleString()} of {pluralize(looked.total, "photo")}
          </EmptyDescription>
          <Progress aria-label="Photos looked at" value={(100 * looked.done) / looked.total} />
        </EmptyHeader>
      )}
    </Empty>
  );
}
