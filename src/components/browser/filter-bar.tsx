import { useMemo } from "react";

import { OptionSelect } from "@/components/option-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUpdateBrowseSearch } from "@/hooks/use-browse-search";
import { useRollsById } from "@/hooks/use-rolls-by-id";
import { useViewAssets } from "@/hooks/use-view-assets";
import { useCollections } from "@/lib/api/collections";
import { compactFilter, filterOptions, type Filter } from "@/lib/filters";
import { tagLabel } from "@/lib/tags";
import { cn } from "@/lib/utils";

const asOptions = (values: string[], label = (v: string) => v) =>
  values.map((value) => ({ value, label: label(value) }));

const RATING_OPTIONS = [1, 2, 3, 4, 5].map((n) => ({
  value: String(n),
  label: `${"★".repeat(n)}${n < 5 ? " or more" : ""}`,
}));

const DATE_FIELDS = [
  { key: "from", label: "From date", placeholder: "From 2026-08" },
  { key: "to", label: "To date", placeholder: "to 2026-09" },
] as const;

export function FilterBar({ filter }: { filter: Filter }) {
  const { inView } = useViewAssets();
  const rollsById = useRollsById();
  const collections = useCollections();
  const updateSearch = useUpdateBrowseSearch();
  const options = useMemo(() => filterOptions(inView, rollsById), [inView, rollsById]);

  const set = (patch: Partial<Filter>) =>
    void updateSearch({ filter: compactFilter({ ...filter, ...patch }) });
  // Moss-edged while it's narrowing the grid.
  const narrowing = (value: string | number) => cn("bg-panel", Boolean(value) && "border-primary");

  return (
    <div className="flex flex-wrap items-center gap-1.5 border-b px-5 py-2.5">
      <OptionSelect
        emptyLabel="Any stock"
        value={filter.stock}
        options={asOptions(options.stocks)}
        onValueChange={(stock) => set({ stock })}
        className={narrowing(filter.stock)}
      />
      <OptionSelect
        emptyLabel="Any camera"
        value={filter.camera}
        options={asOptions(options.cameras)}
        onValueChange={(camera) => set({ camera })}
        className={narrowing(filter.camera)}
      />
      <OptionSelect
        emptyLabel="Any collection"
        value={filter.collection}
        options={collections.map((c) => ({ value: c.id, label: c.name }))}
        onValueChange={(collection) => set({ collection })}
        className={narrowing(filter.collection)}
      />
      <OptionSelect
        emptyLabel="Any tag"
        value={filter.tag}
        options={asOptions(options.tags, tagLabel)}
        onValueChange={(tag) => set({ tag })}
        className={narrowing(filter.tag)}
      />
      <OptionSelect
        emptyLabel="Any rating"
        value={filter.rating ? String(filter.rating) : ""}
        options={RATING_OPTIONS}
        onValueChange={(rating) => set({ rating: Number(rating) })}
        className={narrowing(filter.rating)}
      />
      {DATE_FIELDS.map(({ key, label, placeholder }) => (
        <Input
          key={key}
          aria-label={label}
          placeholder={placeholder}
          value={filter[key]}
          onChange={(e) => set({ [key]: e.target.value.trim() })}
          className={cn(narrowing(filter[key]), "w-26 font-mono")}
        />
      ))}
      <Button
        variant="link"
        size="xs"
        className="text-muted-foreground"
        onClick={() => void updateSearch({ filter: {} })}
      >
        Clear
      </Button>
    </div>
  );
}
