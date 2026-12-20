import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type AiProvider, useSetApiKey } from "@/lib/api/ai-settings";

/** The provider's API key: saved to the Keychain, never shown again, removable. */
export function ApiKeyField({ provider, hasKey }: { provider: AiProvider; hasKey: boolean }) {
  const setApiKey = useSetApiKey(provider);
  const [key, setKey] = useState("");

  if (hasKey) {
    return (
      <div className="flex items-center gap-2.5">
        <span className="text-primary">Key saved</span>
        <Button
          variant="link"
          size="xs"
          className="text-muted-foreground"
          onClick={() => setApiKey.mutate("")}
        >
          Remove
        </Button>
      </div>
    );
  }

  return (
    <form
      className="flex items-center gap-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (key.trim()) setApiKey.mutate(key, { onSuccess: () => setKey("") });
      }}
    >
      <Input
        type="password"
        autoComplete="off"
        placeholder={provider === "bedrock" ? "Bedrock API key" : "sk-ant-…"}
        aria-label="API key"
        value={key}
        onChange={(e) => setKey(e.target.value)}
        className="w-80"
      />
      <Button type="submit" variant="secondary" disabled={!key.trim() || setApiKey.isPending}>
        Save key
      </Button>
    </form>
  );
}
