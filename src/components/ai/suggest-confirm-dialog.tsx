import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { useNavigate } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { useSuggestFlow } from "@/hooks/use-suggest-flow";
import { pluralize } from "@/lib/format";
import { uiStore, useUi } from "@/stores/ui-store";

/**
 * Nothing goes to Claude until the person has seen how many frames, to which
 * model, and roughly what it costs, and said yes. If AI is off or has no key,
 * this says so and offers the settings instead.
 */
export function SuggestConfirmDialog() {
  const request = useUi((s) => s.suggestRequest);
  const { ask, send } = useSuggestFlow();
  const navigate = useNavigate();
  const close = uiStore.actions.dismissSuggestRequest;

  const estimate = request?.estimate;
  const dollars = estimate && (estimate.dollars < 0.01 ? "0.01" : estimate.dollars.toFixed(2));

  return (
    <Dialog open={request !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent showCloseButton={false} className="gap-2.5 bg-popover p-5 sm:max-w-[440px]">
        <HotkeysProvider scope="suggest-confirm" exclusive>
          {estimate?.blocked ? (
            <>
              <DialogTitle className="sr-only">AI suggestions are unavailable</DialogTitle>
              <DialogDescription className="text-foreground">{estimate.blocked}</DialogDescription>
              <DialogFooter>
                <Button variant="secondary" className="border border-input" onClick={close}>
                  Close
                </Button>
                <Button
                  onClick={() => {
                    close();
                    void navigate({ to: "/settings/ai" });
                  }}
                >
                  Open AI settings
                </Button>
              </DialogFooter>
            </>
          ) : estimate?.frames === 0 ? (
            <>
              <DialogTitle className="sr-only">Already suggested</DialogTitle>
              <DialogDescription className="text-foreground">These frames already have suggestions.</DialogDescription>
              <DialogFooter>
                <Button variant="secondary" className="border border-input" onClick={close}>
                  Close
                </Button>
                <Button onClick={() => request && void ask(request.ids, true)}>Ask again</Button>
              </DialogFooter>
            </>
          ) : (
            estimate &&
            request && (
              <>
                <DialogTitle className="text-sm">
                  Send {pluralize(estimate.frames, "frame")} to {estimate.model}?
                </DialogTitle>
                <DialogDescription className="text-[11px] leading-normal">
                  A 1024-pixel copy of each, without metadata, plus the roll's film stock and collection
                  names. About ${dollars} on your API key. Suggestions wait for you to accept them.
                </DialogDescription>
                <DialogFooter>
                  <Button variant="secondary" className="border border-input" onClick={close}>
                    Cancel
                  </Button>
                  <Button autoFocus onClick={() => void send(request.ids, request.again)}>
                    Send
                  </Button>
                </DialogFooter>
              </>
            )
          )}
        </HotkeysProvider>
      </DialogContent>
    </Dialog>
  );
}
