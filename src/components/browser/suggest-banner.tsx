import { Button } from "@/components/ui/button";
import { cancelSuggestions, useSuggesting } from "@/lib/api/suggestions";
import { useActivity } from "@/stores/activity-store";

export function SuggestBanner() {
  const suggesting = useSuggesting();
  const progress = useActivity((s) => s.progress);
  if (!suggesting) return null;

  return (
    <div className="flex items-center gap-3 border-b px-5 py-1.5 text-xs">
      <span className="flex-1">
        Asking Claude… {progress ? `${progress.done} of ${progress.total}` : ""}
      </span>
      <Button variant="outline" size="sm" onClick={() => void cancelSuggestions()}>
        Stop
      </Button>
    </div>
  );
}
