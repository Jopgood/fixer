import { createFileRoute, Navigate } from "@tanstack/react-router";

import { PhotoBrowser } from "@/components/browser/photo-browser";
import { RollChips } from "@/components/browser/roll-chips";
import { RollDetail } from "@/components/detail/roll-detail";
import { RollMenu } from "@/components/menu/roll-menu";
import { useRollsById } from "@/hooks/use-rolls-by-id";

export const Route = createFileRoute("/_vault/_browse/rolls/$rollId")({
  staticData: { view: "roll" },
  component: RollPage,
});

function RollPage() {
  const { rollId } = Route.useParams();
  const roll = useRollsById().get(rollId);
  // Gone after a rebuild, say: back to the whole library.
  if (!roll) return <Navigate to="/photos" />;

  return (
    <PhotoBrowser
      crumbs={{ section: "Rolls", page: roll.name, mono: true }}
      title={`Roll ${roll.name}`}
      titleMenu={<RollMenu roll={roll} />}
      header={<RollChips roll={roll} />}
      quickFilters={["favourites", "untagged", "top-rated"]}
      frameNumbers
      idlePanel={<RollDetail key={roll.id} roll={roll} />}
    />
  );
}
