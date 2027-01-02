import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import { useBrowseSearch } from "@/hooks/use-browse-search";
import { useCurrentView } from "@/hooks/use-current-view";
import { useRemoveSavedView, useSavedViews, useSaveView } from "@/lib/api/saved-views";
import { reported } from "@/lib/query-client";
import { isNarrowed, narrowingOf, sameNarrowing, searchOf, type SavedView } from "@/lib/saved-views";
import { closeWithVault } from "@/lib/vault-toasts";
import { uiStore, useUi } from "@/stores/ui-store";

/**
 * Saving the filters in force as a view, editing the open one, and what can be done to each.
 * An open view shows its filters only while it is edited; a change made from elsewhere, such as
 * a tag's menu, starts an edit too.
 */
export function useSavedViewCommands() {
  const navigate = useNavigate();
  const view = useCurrentView();
  const views = useSavedViews();
  const narrowing = narrowingOf(useBrowseSearch());
  const { mutateAsync: saveAsync, isPending: saving } = useSaveView();
  const { mutateAsync: remove } = useRemoveSavedView();

  const open = view?.kind === "saved" ? views.find(({ id }) => id === view.viewId) : undefined;
  const changed = open !== undefined && !sameNarrowing(open, narrowing);
  const narrowed = isNarrowed(narrowing);

  const draft = useUi((s) => s.viewDraft);
  const choosing = useUi((s) => s.filterMenuOpen || s.editedFilter !== null);
  const editing = open !== undefined && (draft !== null || changed || choosing);
  const name = draft?.name ?? open?.name ?? "";

  const goTo = (saved: SavedView, replace = false) =>
    navigate({ to: "/views/$viewId", params: { viewId: saved.id }, search: searchOf(saved), replace });

  const saveEdit = async (view: SavedView) => {
    await saveAsync({ ...view, ...narrowing, name: name.trim() });
    uiStore.actions.closeFilters();
  };
  const cancelEdit = async (view: SavedView) => {
    await goTo(view, true);
    uiStore.actions.closeFilters();
  };

  return {
    open,
    editing,
    /** The open view's name as edited so far. */
    name,
    saveNew: {
      label: open ? "Save as new view…" : "Save view…",
      run: () => uiStore.actions.askToNameView({ id: "", name: "", ...narrowing }),
      enabled: narrowed && (view?.kind === "all" || changed),
    },
    edit: {
      label: "Edit view",
      run: () => uiStore.actions.editView(),
      enabled: open !== undefined && !editing,
    },
    saveEdit: {
      label: "Save changes to view",
      run: () => open && void saveEdit(open).catch(reported),
      enabled: editing && narrowed && name.trim() !== "" && !saving,
    },
    cancelEdit: {
      label: "Discard changes to view",
      run: () => open && void cancelEdit(open),
      enabled: editing,
    },
    of: (saved: SavedView) => ({
      goTo: { label: `Go to view ${saved.name}`, run: () => void goTo(saved) },
      rename: { label: "Rename…", run: () => uiStore.actions.askToNameView(saved) },
      delete: {
        label: "Delete view",
        run: () =>
          void remove(saved.id)
            .then(() =>
              closeWithVault(
                toast(`Deleted view ${saved.name}`, {
                  description: "Its photos are not deleted.",
                  action: { label: "Undo", onClick: () => void saveAsync(saved).catch(reported) },
                }),
              ),
            )
            .catch(reported),
      },
    }),
  };
}
