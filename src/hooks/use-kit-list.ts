import { useQueryClient } from "@tanstack/react-query";

import { kitQueryOptions, useKit, useSaveKit, type Kit } from "@/lib/api/kit";

/**
 * One of the kit's lists, editable row by row. Keystrokes change the cached
 * kit so the field never lags; the file is written when a field is left, or
 * at once for a row added or removed.
 */
export function useKitList<K extends keyof Kit>(key: K) {
  type Row = Kit[K][number];
  const kit = useKit();
  const saveKit = useSaveKit();
  const queryClient = useQueryClient();

  const current = () => queryClient.getQueryData(kitQueryOptions.queryKey) ?? kit;
  const withRows = (rows: Row[]): Kit => ({ ...current(), [key]: rows });
  const rows = () => current()[key] as Row[];

  return {
    rows: kit[key] as Row[],
    /** As the person types; nothing is saved until `commit`. */
    update: (index: number, patch: Partial<Row>) =>
      queryClient.setQueryData(
        kitQueryOptions.queryKey,
        withRows(rows().map((row, i) => (i === index ? { ...row, ...patch } : row))),
      ),
    commit: () => saveKit.mutate(current()),
    remove: (index: number) => saveKit.mutate(withRows(rows().filter((_, i) => i !== index))),
    add: (row: Row) => saveKit.mutate(withRows([...rows(), row])),
  };
}
