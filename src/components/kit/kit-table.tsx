import type { ReactTable, RowData, TableFeatures } from "@tanstack/react-table";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** Renders any kit table: TanStack Table owns rows and cells, this owns the markup. */
export function KitTable<TFeatures extends TableFeatures, TData extends RowData, TSelected>({
  table,
  columnWidths,
}: {
  table: ReactTable<TFeatures, TData, TSelected>;
  /** Pixel width of each column, in order. */
  columnWidths: number[];
}) {
  return (
    <Table className="w-auto table-fixed">
      <colgroup>
        {columnWidths.map((width, i) => (
          <col key={i} style={{ width }} />
        ))}
      </colgroup>
      <TableHeader>
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id} className="border-0 hover:bg-transparent">
            {group.headers.map((header) => (
              <TableHead key={header.id} className="h-6 px-1 text-[11px] font-normal text-muted-foreground">
                {header.isPlaceholder ? null : <table.FlexRender header={header} />}
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {table.getRowModel().rows.map((row) => (
          <TableRow key={row.id} className="border-0 hover:bg-transparent">
            {row.getAllCells().map((cell) => (
              <TableCell key={cell.id} className="p-0.5 px-1">
                <table.FlexRender cell={cell} />
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
