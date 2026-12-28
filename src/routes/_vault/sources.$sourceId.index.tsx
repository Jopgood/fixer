import { createFileRoute, Navigate } from "@tanstack/react-router";

import { SourceScreen } from "@/components/sources/source-screen";
import { useSources } from "@/lib/api/sources";

export const Route = createFileRoute("/_vault/sources/$sourceId/")({ component: SourcePage });

function SourcePage() {
  const { sourceId } = Route.useParams();
  const source = useSources().find(({ id }) => id === sourceId);
  if (!source) return <Navigate to="/photos" replace />;
  return <SourceScreen key={source.id} source={source} />;
}
