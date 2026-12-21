import { XIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { ButtonTooltip } from "@/components/ui/button-tooltip";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** A kit list. Callers give only their own cells; each row gets a remove button here. */
export function KitSection({
  title,
  addLabel,
  columns,
  rows,
  onAdd,
  onRemove,
}: {
  title: string;
  addLabel: string;
  columns: [header: string, width: number][];
  rows: ReactNode[][];
  onAdd: () => void;
  onRemove: (index: number) => void;
}) {
  return (
    <section className="flex flex-col items-start gap-2.5">
      <h2 className="mt-3.5 text-xs font-bold text-muted-foreground">
        {title} · {rows.length}
      </h2>
      <Table className="w-auto table-fixed">
        <colgroup>
          {columns.map(([header, width]) => (
            <col key={header} style={{ width }} />
          ))}
          <col style={{ width: 32 }} />
        </colgroup>
        <TableHeader>
          <TableRow className="border-0 hover:bg-transparent">
            {[...columns.map(([header]) => header), ""].map((header) => (
              <TableHead key={header} className="h-6 px-1 text-[11px] font-normal text-muted-foreground">
                {header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((cells, index) => (
            <TableRow key={index} className="border-0 hover:bg-transparent">
              {cells.map((cell, column) => (
                <TableCell key={column} className="p-0.5 px-1">
                  {cell}
                </TableCell>
              ))}
              <TableCell className="p-0.5 px-1">
                {/* Rolls that named it keep their text. */}
                <ButtonTooltip label="Remove">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Remove"
                    onClick={() => onRemove(index)}
                    className="text-muted-foreground"
                  >
                    <XIcon />
                  </Button>
                </ButtonTooltip>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Button variant="secondary" onClick={onAdd}>
        {addLabel}
      </Button>
    </section>
  );
}
