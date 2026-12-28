import { useState } from "react";

import { TrashConfirmDialog } from "@/components/browser/trash-confirm-dialog";
import { OptionSelect } from "@/components/option-select";
import { useLastValue } from "@/hooks/use-last-value";
import { useDeletedAssets } from "@/lib/api/assets";
import { useSyncVault } from "@/lib/api/library";
import { useRecentlyDeleted, useSaveRecentlyDeleted } from "@/lib/api/recently-deleted";
import { dueForClearing } from "@/lib/clear-out";
import { pluralize } from "@/lib/format";
import { reported } from "@/lib/query-client";

const PERIODS = [30, 90];

/** How long photos stay in Recently Deleted. Asks first when a shorter time would take some now. */
export function ClearOutSelect() {
  const { clearAfterDays } = useRecentlyDeleted();
  const deleted = useDeletedAssets();
  const save = useSaveRecentlyDeleted();
  const sync = useSyncVault();
  const [asking, setAsking] = useState<{ days: number; count: number } | null>(null);
  const shown = useLastValue(asking);

  const periods = [...new Set([...PERIODS, ...(clearAfterDays ? [clearAfterDays] : [])])];

  const choose = (value: string) => {
    const days = value ? Number(value) : null;
    const count = days ? dueForClearing(deleted, days).length : 0;
    if (days && count) setAsking({ days, count });
    else save.mutate({ clearAfterDays: days });
  };

  // A sync is what clears photos out.
  const clearNow = (days: number) =>
    save
      .mutateAsync({ clearAfterDays: days })
      .then(() => sync.mutateAsync())
      .catch(reported);

  return (
    <>
      <span className="text-muted-foreground">Clear out after</span>
      <OptionSelect
        label="Clear out after"
        value={clearAfterDays ? String(clearAfterDays) : ""}
        emptyLabel="Never"
        options={periods
          .sort((a, b) => a - b)
          .map((days) => ({ value: String(days), label: `${days} days` }))}
        onValueChange={choose}
      />
      <TrashConfirmDialog
        open={asking !== null}
        title={`Clear out ${pluralize(shown?.count ?? 0, "photo")} now?`}
        description={`Photos deleted more than ${shown?.days} days ago move to the Mac's Trash, now and from here on.`}
        action="Clear out"
        onConfirm={() => asking && void clearNow(asking.days)}
        onClose={() => setAsking(null)}
      />
    </>
  );
}
