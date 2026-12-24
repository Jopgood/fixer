import "@fontsource-variable/inter";
import "@fontsource/jetbrains-mono/400.css";
import "./styles.css";

import { focusManager, QueryClientProvider } from "@tanstack/react-query";
import { createHashHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { queryClient } from "@/lib/query-client";
import { routeTree } from "@/routeTree.gen";

const router = createRouter({
  routeTree,
  context: { queryClient },
  // Hash URLs: the bundled app is served from Tauri's asset protocol, which
  // has no server to answer a deep link with index.html.
  history: createHashHistory(),
  defaultPreload: false,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

// By default only a hidden page counts as unfocused, and switching apps on a Mac hides nothing.
focusManager.setEventListener((onFocus) => {
  const listener = () => onFocus();
  window.addEventListener("focus", listener);
  return () => window.removeEventListener("focus", listener);
});

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
