import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { AiModel } from "@/lib/api/ai-settings";

/** Which Claude model tags photos, with what a 36-frame roll costs on each. */
export function ModelPicker({
  models,
  value,
  onValueChange,
}: {
  models: AiModel[];
  value: string;
  onValueChange: (model: string) => void;
}) {
  return (
    <RadioGroup value={value} onValueChange={onValueChange} className="w-full gap-1.5">
      {models.map((model) => (
        <Label key={model.id} className="flex items-center gap-2 font-normal">
          <RadioGroupItem value={model.id} />
          <span className="flex-1">{model.label}</span>
          <span className="font-mono text-[11px] text-muted-foreground">
            ≈ ${model.perRoll.toFixed(2)} a 36-frame roll
          </span>
        </Label>
      ))}
    </RadioGroup>
  );
}
