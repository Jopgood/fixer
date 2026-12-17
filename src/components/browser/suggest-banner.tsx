import { Button } from "@/components/ui/button";
import { cancelSuggestions } from "@/lib/api/suggestions";
import { useActivity } from "@/stores/activity-store";

/** While a batch is out with Claude: how far it has got, and a way to stop it. */
export function SuggestBanner() {
  const suggesting = useActivity((s) => s.suggesting);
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
