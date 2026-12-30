import { FolderInputIcon, FolderSymlinkIcon, MemoryStickIcon } from "lucide-react";

import type { Source } from "@/lib/api/sources";
import { isDisk } from "@/lib/folder-photos";

export function SourceIcon({ path, linked }: Pick<Source, "path" | "linked">) {
  if (linked) return <FolderSymlinkIcon />;
  return isDisk(path) ? <MemoryStickIcon /> : <FolderInputIcon />;
}
