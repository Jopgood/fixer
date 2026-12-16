import { invoke } from "@tauri-apps/api/core";

export type Vault = { path: string; name: string; id: string };
export type Asset = {
  id: number; path: string; originalFilename: string; thumb: string | null; favorite: boolean;
  capturedAt: string | null; camera: string | null; lens: string | null;
  width: number | null; height: number | null;
};
export type ImportReport = {
  folder: string | null; imported: number; duplicates: number; videos: number; other: number; failed: string[];
};

export const recentVaults = () => invoke<string[]>("recent_vaults");
export const createVault = (path: string) => invoke<Vault>("create_vault", { path });
export const openVault = (path: string) => invoke<Vault>("open_vault", { path });
export const listAssets = () => invoke<Asset[]>("list_assets");
export const importFolder = (source: string) => invoke<ImportReport>("import_folder", { source });
export const toggleFavorite = (id: number) => invoke<boolean>("toggle_favorite", { id });
export const rebuildIndex = () => invoke<number>("rebuild_index");
