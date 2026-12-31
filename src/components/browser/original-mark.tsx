import { CloudIcon, FileQuestionIcon, UnplugIcon } from "lucide-react";

import { useOriginal } from "@/hooks/use-original";
import type { Asset } from "@/lib/api/assets";

const MARKS = {
  offline: { Icon: UnplugIcon, label: "Original not connected" },
  onlineOnly: { Icon: CloudIcon, label: "Original is online only" },
  missing: { Icon: FileQuestionIcon, label: "Original is missing" },
};

/** On the corner of a photo whose original can't be opened right now. */
export function OriginalMark({ asset }: { asset: Asset }) {
  const { state } = useOriginal(asset);
  if (state === "vault" || state === "here") return null;
  const { Icon, label } = MARKS[state];

  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className="absolute right-1 bottom-1 grid size-5 place-content-center rounded bg-background/75 text-foreground"
    >
      <Icon className="size-3" />
    </span>
  );
}
