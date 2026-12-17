import { useMemo } from "react";

import { useRolls } from "@/lib/api/rolls";
import type { RollsById } from "@/lib/filters";

export function useRollsById(): RollsById {
  const rolls = useRolls();
  return useMemo(() => new Map(rolls.map((roll) => [roll.id, roll])), [rolls]);
}
