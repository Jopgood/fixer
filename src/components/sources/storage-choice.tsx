import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

/** Whether a folder's photos are copied into the vault or linked. */
export function StorageChoice({
  linked,
  disabled,
  onChange,
  copyNote,
  linkNote,
}: {
  linked: boolean;
  disabled?: boolean;
  onChange: (linked: boolean) => void;
  copyNote: string;
  linkNote: string;
}) {
  return (
    <RadioGroup
      aria-label="Where photos are kept"
      disabled={disabled}
      value={linked ? "link" : "copy"}
      onValueChange={(value) => onChange(value === "link")}
    >
      <Field orientation="horizontal">
        <RadioGroupItem value="copy" id="storage-copy" />
        <FieldContent>
          <FieldLabel htmlFor="storage-copy" className="text-xs">
            Copy into the vault
          </FieldLabel>
          <FieldDescription className="text-xs">{copyNote}</FieldDescription>
        </FieldContent>
      </Field>
      <Field orientation="horizontal">
        <RadioGroupItem value="link" id="storage-link" />
        <FieldContent>
          <FieldLabel htmlFor="storage-link" className="text-xs">
            Leave where they are
          </FieldLabel>
          <FieldDescription className="text-xs">{linkNote}</FieldDescription>
        </FieldContent>
      </Field>
    </RadioGroup>
  );
}
