import { ReviewButton } from "@/components/review/review-button";
import { useSimilarCommands } from "@/hooks/use-similar-commands";

export function SimilarBar() {
  const { leaveGroup, keepGroup, tickSharpest, keepTickedForNow, keepTicked } = useSimilarCommands();

  return (
    <div
      role="group"
      aria-label="Decide"
      data-keeps-ring
      className="flex min-h-10 flex-none flex-wrap items-center justify-center gap-2 border-t px-5 pt-3"
    >
      <ReviewButton command={leaveGroup} variant="ghost" />
      {keepGroup.enabled && <ReviewButton command={keepGroup} variant="outline" />}
      {tickSharpest.enabled && <ReviewButton command={tickSharpest} variant="outline" />}
      {keepTickedForNow.enabled && <ReviewButton command={keepTickedForNow} variant="outline" />}
      <ReviewButton command={keepTicked} />
    </div>
  );
}
