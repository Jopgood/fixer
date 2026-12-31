import { Link } from "@tanstack/react-router";
import { RefreshCwIcon } from "lucide-react";
import { useState } from "react";

import { AutosaveField } from "@/components/autosave-field";
import { SourceStorage } from "@/components/sources/source-storage";
import { DateRangeFields } from "@/components/sources/date-range-fields";
import { Button } from "@/components/ui/button";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useImportPhotos } from "@/hooks/use-import-photos";
import { useSourceCommands } from "@/hooks/use-source-commands";
import type { Asset } from "@/lib/api/assets";
import { useUpdateSource, type SourceState, type SourceSync } from "@/lib/api/sources";
import { homePath } from "@/lib/folder-photos";
import { formatDayAndTime, pluralize } from "@/lib/format";
import { added, addedVerb } from "@/lib/import-report";

/** A source's rules, and the button that syncs it. */
export function SourcePanel({
  source,
  syncs,
  linked,
  copied,
}: {
  source: SourceState;
  syncs: SourceSync[];
  linked: Asset[];
  /** How many of the photos it brought in are in the vault. */
  copied: number;
}) {
  const { sync, remove } = useSourceCommands()(source);
  const { syncSource } = useImportPhotos();
  const { mutateAsync: save } = useUpdateSource(source.id);
  const [bringBack, setBringBack] = useState(false);

  return (
    <aside className="flex w-74 flex-none flex-col gap-4 overflow-y-auto border-l p-5">
      <div className="flex flex-col gap-2">
        <AutosaveField
          label="Name"
          focusTarget="source-name"
          value={source.name}
          onSave={(name) => void save({ name }).catch(() => {})}
        />
        <p className="font-mono text-[11px] wrap-anywhere text-muted-foreground">{homePath(source.path)}</p>
      </div>
      <SourceStorage source={source} linked={linked} copied={copied} />
      <DateRangeFields value={source} onSave={save} />
      <Field orientation="horizontal" className="justify-between">
        <span className="text-muted-foreground">Sync</span>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          aria-label="When to sync"
          value={source.automatic ? "automatic" : "asked"}
          onValueChange={(when) => {
            if (when) void save({ automatic: when === "automatic" }).catch(() => {});
          }}
        >
          <ToggleGroupItem value="asked" className="h-7 text-xs">
            When I ask
          </ToggleGroupItem>
          <ToggleGroupItem value="automatic" className="h-7 text-xs">
            Automatic
          </ToggleGroupItem>
        </ToggleGroup>
      </Field>
      <Field orientation="horizontal">
        <FieldContent>
          <FieldLabel htmlFor="review-new" className="text-xs">
            Review new photos
          </FieldLabel>
          <FieldDescription className="text-xs">Add new photos to To review.</FieldDescription>
        </FieldContent>
        <Switch
          id="review-new"
          size="sm"
          checked={source.review}
          onCheckedChange={(review) => void save({ review }).catch(() => {})}
        />
      </Field>
      {source.leftOut.length > 0 && (
        <p className="text-muted-foreground">
          {pluralize(source.leftOut.length, "photo")} you left out.{" "}
          <Button
            variant="link"
            size="sm"
            className="h-auto p-0"
            onClick={() => void save({ leftOut: [] }).catch(() => {})}
          >
            Include {source.leftOut.length === 1 ? "it" : "them"}
          </Button>
        </p>
      )}
      <Separator />
      <Field orientation="horizontal">
        <FieldContent>
          <FieldLabel htmlFor="bring-back" className="text-xs">
            Include photos I’ve deleted
          </FieldLabel>
          <FieldDescription className="text-xs">
            For the next sync only.{" "}
            {source.connected && (
              <Link to="/sources/$sourceId/deleted" params={{ sourceId: source.id }}>
                Choose photos instead
              </Link>
            )}
          </FieldDescription>
        </FieldContent>
        <Switch id="bring-back" size="sm" checked={bringBack} onCheckedChange={setBringBack} />
      </Field>
      <Button
        disabled={!sync.enabled}
        onClick={() => {
          setBringBack(false);
          void syncSource(source, bringBack);
        }}
      >
        <RefreshCwIcon data-icon="inline-start" />
        {sync.label}
      </Button>
      {syncs.length > 0 && (
        <>
          <Separator />
          <section className="flex flex-col gap-2">
            <h2 className="font-semibold">Past syncs</h2>
            <ul className="flex flex-col gap-1.5 text-muted-foreground">
              {syncs.map((past) => (
                <li key={past.importedAt} className="flex justify-between gap-3">
                  <span>{formatDayAndTime(past.importedAt)}</span>
                  <span>
                    {added(past).toLocaleString()} {addedVerb(past)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
      <div className="mt-auto flex flex-col items-start gap-1.5 pt-2">
        <Button variant="outline" size="sm" onClick={remove.run}>
          {remove.label}
        </Button>
        <p className="text-muted-foreground">
          {linked.length > 0
            ? "Hides linked photos. Original files are not deleted."
            : "Photos in your vault are not removed."}
        </p>
      </div>
    </aside>
  );
}
