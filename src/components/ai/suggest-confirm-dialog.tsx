import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { useNavigate } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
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

  // A notice (blocked, or nothing to send) shows only its text; the question itself has a title.
  const dialog = (() => {
    if (!request) return null;
    const { estimate } = request;
    if (estimate.blocked) {
      return {
        confirm: false,
        title: "AI suggestions are unavailable",
        text: estimate.blocked,
        action: "Open AI settings",
        run: () => {
          close();
          void navigate({ to: "/settings/ai" });
        },
      };
    }
    if (estimate.frames === 0) {
      return {
        confirm: false,
        title: "Already suggested",
        text: "These frames already have suggestions.",
        action: "Ask again",
        run: () => void ask(request.ids, true),
      };
    }
    const dollars = estimate.dollars < 0.01 ? "0.01" : estimate.dollars.toFixed(2);
    return {
      confirm: true,
      title: `Send ${pluralize(estimate.frames, "frame")} to ${estimate.model}?`,
      text: `A 1024-pixel copy of each, without metadata, plus the roll's film stock and collection names. About $${dollars} on your API key. Suggestions wait for you to accept them.`,
      action: "Send",
      run: () => void send(request.ids, request.again),
    };
  })();

  return (
    <Dialog open={dialog !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent showCloseButton={false} className="gap-2.5 bg-popover p-5 sm:max-w-[440px]">
        <HotkeysProvider scope="suggest-confirm" exclusive>
          {dialog && (
            <>
              <DialogTitle className={dialog.confirm ? "text-sm" : "sr-only"}>{dialog.title}</DialogTitle>
              <DialogDescription
                className={dialog.confirm ? "text-[11px] leading-normal" : "text-foreground"}
              >
                {dialog.text}
              </DialogDescription>
              <DialogFooter>
                <Button variant="secondary" onClick={close}>
                  {dialog.confirm ? "Cancel" : "Close"}
                </Button>
                <Button autoFocus={dialog.confirm} onClick={dialog.run}>
                  {dialog.action}
                </Button>
              </DialogFooter>
            </>
          )}
        </HotkeysProvider>
      </DialogContent>
    </Dialog>
  );
}
