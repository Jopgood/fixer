import { useState } from "react";
import type { Vault } from "./api";
import Welcome from "./Welcome";
import Library from "./Library";

export default function App() {
  const [vault, setVault] = useState<Vault | null>(null);
  return vault ? <Library vault={vault} onClose={() => setVault(null)} /> : <Welcome onOpen={setVault} />;
}
