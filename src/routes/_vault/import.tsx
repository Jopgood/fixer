import { createFileRoute, Navigate, useNavigate } from "@tanstack/react-router";
import { z } from "zod";

import { BrowserTopbar } from "@/components/browser/browser-topbar";
import { FolderScanning } from "@/components/sources/folder-scanning";
import { ImportPicker } from "@/components/sources/import-picker";
import { useFolderScan, useSources } from "@/lib/api/sources";
import { fileName } from "@/lib/folder-photos";
import { pluralize } from "@/lib/format";

export const Route = createFileRoute("/_vault/import")({
  validateSearch: z.object({ path: z.string().catch("") }),
  component: ImportPage,
});

function ImportPage() {
  const { path } = Route.useSearch();
  const navigate = useNavigate();
  const { data: scan, progress, error } = useFolderScan(path, !!path);
  const folder = scan?.path ?? path;
  const source = useSources().find((source) => source.path === folder);
  if (!path) return <Navigate to="/photos" replace />;
  if (source) return <Navigate to="/sources/$sourceId" params={{ sourceId: source.id }} replace />;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <BrowserTopbar crumbs={{ section: "Import", page: scan?.name ?? fileName(path) }}>
        {scan && <span className="text-muted-foreground">{pluralize(scan.photos.length, "photo")}</span>}
      </BrowserTopbar>
      {scan ? (
        <ImportPicker key={scan.path} scan={scan} />
      ) : (
        <FolderScanning
          path={path}
          progress={progress}
          error={error}
          onCancel={() => void navigate({ to: "/photos" })}
        />
      )}
    </div>
  );
}
