import { useQuery } from "@tanstack/react-query";
import { useRef } from "react";

import { useSeen } from "@/hooks/use-seen";
import { folderThumbQueryOptions } from "@/lib/api/sources";
import { fileSrc } from "@/lib/tauri";

/** A photo that isn't in the vault, read from its folder once it's scrolled to. */
export function FolderThumb({ path }: { path: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useSeen(ref);
  const { data: thumb } = useQuery({ ...folderThumbQueryOptions(path), enabled: seen });

  return (
    <div ref={ref} className="size-full">
      {thumb && (
        <img
          src={fileSrc(thumb)}
          alt=""
          decoding="async"
          draggable={false}
          className="block size-full object-cover"
        />
      )}
    </div>
  );
}
