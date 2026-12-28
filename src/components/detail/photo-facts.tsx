import { XIcon } from "lucide-react";

import { AutosaveField } from "@/components/autosave-field";
import { DateField } from "@/components/date-field";
import { Button } from "@/components/ui/button";
import { ButtonTooltip } from "@/components/ui/button-tooltip";
import { useSelectionActions } from "@/hooks/use-selection-actions";
import type { Asset } from "@/lib/api/assets";
import { useKit, useSaveKit } from "@/lib/api/kit";
import { KIT_LISTS, rememberInKit } from "@/lib/kit";
import { sharedFact, type PhotoFact } from "@/lib/photo-facts";

const KIT_FIELDS = [
  { fact: "camera", label: "Camera", list: KIT_LISTS.cameras, placeholder: "Nikon FM2" },
  { fact: "lens", label: "Lens", list: KIT_LISTS.lenses, placeholder: "50mm f/1.4" },
  { fact: "stock", label: "Film stock", list: KIT_LISTS.stocks, placeholder: "Kodak Portra 400" },
] as const;

/**
 * Shot date, camera, lens and film stock, for one photo or everything selected.
 * An untouched field never saves, so a "Mixed" one leaves the photos as they are.
 */
export function PhotoFacts({
  assets,
  isShown = () => true,
}: {
  assets: Asset[];
  isShown?: (fact: PhotoFact) => boolean;
}) {
  const { edit, save } = useSelectionActions();
  const kit = useKit();
  const saveKit = useSaveKit();

  const field = (fact: PhotoFact, label: string, example: string) => {
    const { value, fallback, mixed, overridesFile } = sharedFact(assets, fact);
    const goBack = `Use the ${label.toLowerCase()} from the file`;
    return {
      label,
      value,
      fallback,
      placeholder: mixed ? "Mixed" : `e.g. ${example}`,
      focusTarget: fact,
      hint: overridesFile ? (
        <ButtonTooltip label={goBack}>
          <Button
            variant="ghost"
            size="icon"
            className="size-6 text-muted-foreground"
            aria-label={goBack}
            onClick={() => edit({ kind: fact, value: "" })}
          >
            <XIcon className="size-3" />
          </Button>
        </ButtonTooltip>
      ) : fallback ? (
        <span className="text-[11px] text-muted-foreground">EXIF</span>
      ) : undefined,
    };
  };

  return (
    <>
      {isShown("shotDate") && (
        <DateField
          {...field("shotDate", "Shot", "Aug 2026")}
          allowTime
          onSave={(value) => save({ kind: "shotDate", value })}
        />
      )}
      {KIT_FIELDS.filter(({ fact }) => isShown(fact)).map(({ fact, label, list, placeholder }) => (
        <AutosaveField
          key={fact}
          {...field(fact, label, placeholder)}
          list={list}
          onSave={(value) => {
            edit({ kind: fact, value });
            const grown = rememberInKit(kit, fact, value);
            if (grown) saveKit.mutate(grown);
          }}
        />
      ))}
    </>
  );
}
