import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useTurnOnSmartSearch } from "@/hooks/use-turn-on-smart-search";
import { useRemoveSmartSearch, useSmartSearch } from "@/lib/api/smart-search";
import { formatMegabytes } from "@/lib/format";

export function SmartSearchSetting() {
  const smart = useSmartSearch();
  const { turnOn, pending } = useTurnOnSmartSearch();
  const remove = useRemoveSmartSearch();
  if (!smart) return null;

  return (
    <>
      <Label className="font-normal">
        <Checkbox
          checked={smart.installed || pending}
          disabled={pending || remove.isPending}
          onCheckedChange={(on) => (on === true ? void turnOn() : remove.mutate())}
        />
        Turn on smart search
      </Label>
      <p className="text-[11px] text-muted-foreground">
        Search by what's in a photo ("red door in the rain"), not only its tags. It runs on this Mac and works
        offline: a one-time {formatMegabytes(smart.downloadBytes)} download, kept beside the index, never in
        the vault. Nothing is sent anywhere.
      </p>
    </>
  );
}
