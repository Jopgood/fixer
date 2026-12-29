import { CheckIcon, HeartIcon, XIcon } from "lucide-react";

import { ReviewButton } from "@/components/review/review-button";
import { useReviewCommands } from "@/hooks/use-review-commands";
import { cn } from "@/lib/utils";

export function ReviewControls({ favourite: isFavourite }: { favourite: boolean }) {
  const { undo, remove, skip, keep, favourite } = useReviewCommands();

  return (
    <div role="group" aria-label="Decide" className="flex flex-none justify-center gap-2 px-5">
      <ReviewButton command={undo} variant="ghost" />
      <ReviewButton command={remove} variant="outline">
        <XIcon data-icon="inline-start" />
      </ReviewButton>
      <ReviewButton command={skip} variant="outline" />
      <ReviewButton command={keep}>
        <CheckIcon data-icon="inline-start" />
      </ReviewButton>
      <ReviewButton command={{ ...favourite, label: "Favourite" }} variant="ghost" aria-pressed={isFavourite}>
        <HeartIcon data-icon="inline-start" className={cn(isFavourite && "fill-primary text-primary")} />
      </ReviewButton>
    </div>
  );
}
