import { KitSection } from "@/components/kit/kit-section";
import { KitTextCell } from "@/components/kit/kit-text-cell";
import { useKitList } from "@/hooks/use-kit-list";
import { EMPTY_GEAR } from "@/lib/kit";

const NAMES = {
  cameras: { title: "Cameras", addLabel: "Add camera" },
  lenses: { title: "Lenses", addLabel: "Add lens" },
};

const COLUMNS: [string, number][] = [
  ["Maker", 140],
  ["Model", 220],
  ["Nickname", 160],
];

export function GearList({ list }: { list: "cameras" | "lenses" }) {
  const { rows, update, commit, remove, add } = useKitList(list);

  return (
    <KitSection
      {...NAMES[list]}
      columns={COLUMNS}
      onAdd={() => add(EMPTY_GEAR)}
      onRemove={remove}
      rows={rows.map((gear, i) => [
        <KitTextCell value={gear.maker} onChange={(maker) => update(i, { maker })} onCommit={commit} />,
        <KitTextCell value={gear.model} onChange={(model) => update(i, { model })} onCommit={commit} />,
        <KitTextCell
          value={gear.nickname}
          placeholder="optional"
          onChange={(nickname) => update(i, { nickname })}
          onCommit={commit}
        />,
      ])}
    />
  );
}
