import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { fileName, isCard, placeNoun } from "@/lib/folder-photos";

export type Keeping = {
  keep: boolean;
  /** Empty for the folder's own name. */
  name: string;
  automatic: boolean;
};

/** The import screen's options: whether to come back to this folder, and how. */
export function KeepAsSource({
  path,
  value: { keep, name, automatic },
  onChange,
}: {
  path: string;
  value: Keeping;
  onChange: (change: Partial<Keeping>) => void;
}) {
  return (
    <Accordion type="single" collapsible>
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
            <>
              <Field>
                <FieldLabel htmlFor="source-name" className="text-xs">
                  Name
                </FieldLabel>
                <Input
                  id="source-name"
                  value={name}
                  placeholder={fileName(path)}
                  onChange={(e) => onChange({ name: e.target.value })}
                />
              </Field>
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
            </>
          )}
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
