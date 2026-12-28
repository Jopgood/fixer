import { createFileRoute, Navigate } from "@tanstack/react-router";
import { z } from "zod";

import { DeletedBeforeScreen } from "@/components/sources/deleted-before-screen";
import { useSources } from "@/lib/api/sources";
import { DELETED_TABS } from "@/lib/folder-photos";

export const Route = createFileRoute("/_vault/sources/$sourceId/deleted")({
  validateSearch: z.object({
    /** Which of them to show; absent for all. */
    show: z.enum(DELETED_TABS).optional().catch(undefined),
  }),
  component: DeletedBeforePage,
});

function DeletedBeforePage() {
  const { sourceId } = Route.useParams();
  const { show } = Route.useSearch();
  const navigate = Route.useNavigate();
  const source = useSources().find(({ id }) => id === sourceId);
  if (!source) return <Navigate to="/photos" replace />;
  return (
    <DeletedBeforeScreen
      key={source.id}
      source={source}
      tab={show}
      onTab={(tab) => void navigate({ search: { show: tab }, replace: true })}
    />
  );
}
