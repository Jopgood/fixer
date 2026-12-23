import { MenuCommands } from "@/components/menu/menu-commands";
import { useRollCommands } from "@/hooks/use-roll-commands";
import { useAiEnabled } from "@/lib/api/ai-settings";
import type { Roll } from "@/lib/api/rolls";

export function RollMenu({ roll }: { roll: Roll }) {
  const { rename, suggest, reveal } = useRollCommands()(roll);
  const aiEnabled = useAiEnabled();

  return <MenuCommands sections={[[rename, ...(aiEnabled ? [suggest] : []), reveal]]} />;
}
