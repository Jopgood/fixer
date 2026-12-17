import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { defineConfig } from "vite";

/** Set by `tauri dev` when the app runs on a phone or another machine. */
const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
  plugins: [tanstackRouter({ target: "react", autoCodeSplitting: true }), react(), tailwindcss()],
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  // The bundle ships inside the app and loads from disk, so its size matters
  // far less than on the web; routes are still split per page.
  build: { chunkSizeWarningLimit: 800 },
  // Keep Rust errors on screen: Vite would otherwise clear them.
  clearScreen: false,
  server: {
    // Tauri expects this exact port (tauri.conf.json `devUrl`).
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
    watch: { ignored: ["**/src-tauri/**"] },
  },
});
