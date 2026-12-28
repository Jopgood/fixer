import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { isCard, placeNoun } from "@/lib/folder-photos";

export type Keeping = { keep: boolean; automatic: boolean };

/** The import screen's options: whether to come back to this folder, and how. */
export function KeepAsSource({
  path,
  value: { keep, automatic },
  onChange,
  defaultOpen,
}: {
  path: string;
  value: Keeping;
  onChange: (change: Partial<Keeping>) => void;
  defaultOpen: boolean;
}) {
  return (
    <Accordion type="single" collapsible defaultValue={defaultOpen ? "options" : undefined}>
      <AccordionItem value="options">
        <AccordionTrigger className="py-1 text-xs">Options</AccordionTrigger>
        <AccordionContent className="flex flex-col gap-3 pt-2 pb-1 text-xs">
          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor="keep-as-source" className="text-xs">
                Keep as a source
              </FieldLabel>
              <FieldDescription className="text-xs">
                Puts this {placeNoun(path)} in the sidebar, so next time you only sync what’s new.
              </FieldDescription>
            </FieldContent>
            <Switch
              id="keep-as-source"
              size="sm"
              checked={keep}
              onCheckedChange={(checked) => onChange({ keep: checked })}
            />
          </Field>
          {keep && (
            <RadioGroup
              aria-label="When to sync"
              value={automatic ? "automatic" : "asked"}
              onValueChange={(when) => onChange({ automatic: when === "automatic" })}
              className="gap-2"
            >
              <Label className="font-normal">
                <RadioGroupItem value="asked" />
                Sync when I ask
              </Label>
              <Label className="font-normal">
                <RadioGroupItem value="automatic" />
                {isCard(path) ? "Sync when it’s plugged in" : "Sync automatically"}
              </Label>
            </RadioGroup>
          )}
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
