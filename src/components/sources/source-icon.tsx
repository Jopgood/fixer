import { FolderInputIcon, MemoryStickIcon } from "lucide-react";

import { isCard } from "@/lib/folder-photos";

export function SourceIcon({ path }: { path: string }) {
  return isCard(path) ? <MemoryStickIcon /> : <FolderInputIcon />;
}
