import { useQueryClient } from "@tanstack/react-query";

import { kitQueryOptions, useKit, useSaveKit, type Kit } from "@/lib/api/kit";

/** One of the kit's lists, editable row by row. Every change is saved at once. */
export function useKitList<K extends keyof Kit>(key: K) {
  type Row = Kit[K][number];
  const kit = useKit();
  const saveKit = useSaveKit();
  const queryClient = useQueryClient();

  const save = (change: (rows: Row[]) => Row[]) => {
    const current = queryClient.getQueryData(kitQueryOptions.queryKey) ?? kit;
    saveKit.mutate({ ...current, [key]: change(current[key]) });
  };

  return {
    rows: kit[key] as Row[],
    update: (index: number, patch: Partial<Row>) =>
      save((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row))),
    remove: (index: number) => save((rows) => rows.filter((_, i) => i !== index)),
    add: (row: Row) => save((rows) => [...rows, row]),
  };
}
