import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { ApiKeyField } from "@/components/ai/api-key-field";
import { ModelPicker } from "@/components/ai/model-picker";
import { SmartSearchSetting } from "@/components/ai/smart-search-setting";
import { UpdatesSetting } from "@/components/app/updates-setting";
import { StorageSetting } from "@/components/storage/storage-setting";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  type AiProvider,
  aiSettingsQueryOptions,
  useAiSettings,
  useSaveAiSettings,
} from "@/lib/api/ai-settings";

export const Route = createFileRoute("/_vault/settings")({
  loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(aiSettingsQueryOptions),
  component: SettingsPage,
});

function SettingsPage() {
  const settings = useAiSettings();
  const saveSettings = useSaveAiSettings();
  const save = (patch: Partial<typeof settings>) => saveSettings.mutate({ ...settings, ...patch });

  const bedrock = settings.provider === "bedrock";

  return (
    <div className="flex max-w-[640px] flex-1 flex-col items-start gap-2.5 overflow-y-auto px-6 py-5">
      <h1 className="text-xl font-bold">Updates</h1>
      <UpdatesSetting />

      <h1 className="mt-6 text-xl font-bold">Storage</h1>
      <Note>For this vault on this Mac. Original files are never changed here.</Note>
      <StorageSetting />

      <h1 className="mt-6 text-xl font-bold">AI suggestions</h1>
      <Note>
        Claude can suggest tags, a caption and a place for each photo. You accept or reject every suggestion;
        nothing is written as fact until you do. These settings are for this vault on this Mac only.
      </Note>
      <Label className="font-normal">
        <Checkbox
          checked={settings.enabled}
          onCheckedChange={(enabled) => save({ enabled: enabled === true })}
        />
        Turn on AI suggestions
      </Label>

      <Heading>API key</Heading>
      <RadioGroup
        aria-label="Provider"
        value={settings.provider}
        onValueChange={(provider) => save({ provider: provider as AiProvider })}
        className="flex gap-5"
      >
        <Label className="font-normal">
          <RadioGroupItem value="anthropic" />
          Anthropic
        </Label>
        <Label className="font-normal">
          <RadioGroupItem value="bedrock" />
          Amazon Bedrock
        </Label>
      </RadioGroup>
      <Note>
        {bedrock
          ? "An Amazon Bedrock API key, from the Bedrock console in AWS. "
          : "An Anthropic API key, from console.anthropic.com. "}
        Kept in your Mac's Keychain, never in the vault.
      </Note>
      {bedrock && (
        <Label className="font-normal">
          AWS region
          <Input
            key={settings.region}
            defaultValue={settings.region}
            placeholder="us-east-1"
            autoComplete="off"
            spellCheck={false}
            className="w-40 font-mono"
            onBlur={(e) => {
              const region = e.target.value.trim();
              if (region !== settings.region) save({ region });
            }}
          />
        </Label>
      )}
      <ApiKeyField key={settings.provider} provider={settings.provider} hasKey={settings.hasKey} />

      <Heading>Model</Heading>
      <ModelPicker
        models={settings.models}
        value={settings.model}
        onValueChange={(model) => save({ model })}
      />

      <Heading>What is sent</Heading>
      <ul className="m-0 list-disc pl-4.5 text-[11px] leading-[1.7] text-muted-foreground">
        <li>A 1024-pixel copy of each photo you choose, with all metadata removed (no GPS, no EXIF)</li>
        <li>The photo's film stock, the names of its collections, and its tags and place</li>
        <li>Never your original files, file or folder names, or anything about you</li>
      </ul>
      <Label className="font-normal">
        <Checkbox
          checked={settings.sendTags}
          onCheckedChange={(sendTags) => save({ sendTags: sendTags === true })}
        />
        Also send my 200 most-used tags, so Claude reuses them
      </Label>

      <h1 className="mt-6 text-xl font-bold">Smart search</h1>
      <SmartSearchSetting />
    </div>
  );
}

function Heading({ children }: { children: ReactNode }) {
  return <h2 className="mt-3.5 text-xs font-bold text-muted-foreground">{children}</h2>;
}

function Note({ children }: { children: ReactNode }) {
  return <p className="text-[11px] text-muted-foreground">{children}</p>;
}
