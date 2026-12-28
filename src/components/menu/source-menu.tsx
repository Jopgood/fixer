import { MenuCommands } from "@/components/menu/menu-commands";
import { useSourceCommands } from "@/hooks/use-source-commands";
import type { SourceState } from "@/lib/api/sources";

export function SourceMenu({ source }: { source: SourceState }) {
  const { sync, reveal, remove } = useSourceCommands()(source);

  return <MenuCommands sections={[[sync, reveal], [remove]]} />;
}
