/** The photo to move to when `leaving` go: the next one after `from`, or else the one before. */
export function neighbour(orderedIds: readonly number[], leaving: readonly number[], from: number) {
  const gone = new Set(leaving);
  const at = orderedIds.indexOf(from);
  const stays = (id: number) => !gone.has(id);
  return orderedIds.slice(at + 1).find(stays) ?? orderedIds.slice(0, Math.max(at, 0)).findLast(stays) ?? null;
}
