import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useCheckForUpdates } from "@/hooks/use-check-for-updates";
import { useIsCheckingForUpdate, useSaveUpdateAutomatically, useUpdateInfo } from "@/lib/api/updates";
import { formatRelativeTime } from "@/lib/format";

export function UpdatesSetting() {
  const info = useUpdateInfo();
  const checking = useIsCheckingForUpdate();
  const check = useCheckForUpdates();
  const save = useSaveUpdateAutomatically();
  if (!info) return null;

  const status = info.ready
    ? `${info.ready.version} is ready to install.`
    : info.checkedAt
      ? `Up to date. Checked ${formatRelativeTime(info.checkedAt)}.`
      : "Not checked since Fixer opened.";

  return (
    <div className="w-full divide-y divide-border rounded-lg border">
      <div className="flex items-center gap-4 px-4 py-3.5">
        <div className="flex flex-1 flex-col gap-0.5">
          <span className="font-medium">
            Fixer <span className="font-mono text-xs">{info.version}</span>
          </span>
          <span className="text-[11px] text-muted-foreground">{status}</span>
        </div>
        <Button variant="secondary" disabled={checking} onClick={() => void check()}>
          Check for updates
        </Button>
      </div>
      <Label className="gap-4 px-4 py-3.5 leading-normal font-normal">
        <span className="flex flex-1 flex-col gap-0.5">
          <span className="font-medium">Update automatically</span>
          <span className="text-[11px] text-muted-foreground">
            Fixer downloads new versions from GitHub and installs them when it closes. Nothing about you or
            your photos is sent.
          </span>
        </span>
        <Checkbox checked={info.automatic} onCheckedChange={(on) => save.mutate(on === true)} />
      </Label>
    </div>
  );
}
