import { CheckIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { useReviewCommands } from "@/hooks/use-review-commands";
import { useReviewPhotos } from "@/hooks/use-review-photos";
import { tallyText } from "@/lib/review";

/** No group of similar photos is left to decide. */
export function SimilarDecided() {
  const { counts } = useReviewPhotos();
  const { undo, keepRest, goThroughSkipped } = useReviewCommands();

  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <CheckIcon />
        </EmptyMedia>
        <EmptyTitle>Every group is decided</EmptyTitle>
        <EmptyDescription>{tallyText(counts)}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row justify-center">
        {[undo, keepRest, goThroughSkipped]
          .filter((command) => command.enabled)
          .map((command) => (
            <Button key={command.label} variant="outline" onClick={command.run}>
              {command.label}
            </Button>
          ))}
      </EmptyContent>
    </Empty>
  );
}
