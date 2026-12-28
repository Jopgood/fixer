import { HotkeysProvider } from "@tanstack/react-hotkeys";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type TrashConfirmDialogProps = {
  open: boolean;
  title: string;
  description: string;
  action: string;
  onConfirm: () => void;
  onClose: () => void;
};

/** Asked before any photo's file leaves the vault. */
export function TrashConfirmDialog({
  open,
  title,
  description,
  action,
  onConfirm,
  onClose,
}: TrashConfirmDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <AlertDialogContent size="sm">
        <HotkeysProvider scope="trash-confirm" exclusive>
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={onConfirm}>
              {action}
            </AlertDialogAction>
          </AlertDialogFooter>
        </HotkeysProvider>
      </AlertDialogContent>
    </AlertDialog>
  );
}
