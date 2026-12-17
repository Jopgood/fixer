import { Progress } from "@/components/ui/progress";
import { useActivity } from "@/stores/activity-store";

/** A thin moss line across the top of the frame while an import or AI batch runs. */
export function ActivityBar() {
  const progress = useActivity((s) => s.progress);
  if (!progress) return null;

  const percent = progress.total ? (100 * progress.done) / progress.total : 0;
  return (
    <Progress
      value={percent}
      aria-label="Progress"
      className="absolute inset-x-0 top-0 z-10 h-0.5 rounded-none bg-input"
    />
  );
}
