import { useEffect, useState } from "react";

import { useReducedMotion } from "@/hooks/use-reduced-motion";

/** How long each character takes to appear. */
const CHARACTER_MS = 18;

/**
 * A just-arrived AI caption types itself out. Anything older, or anything
 * under Reduce Motion, is shown whole.
 */
export function TypedText({ text, fresh }: { text: string; fresh: boolean }) {
  const reducedMotion = useReducedMotion();
  const still = !fresh || reducedMotion;
  const [shown, setShown] = useState(still ? text.length : 0);

  useEffect(() => {
    if (still) {
      setShown(text.length);
      return;
    }
    setShown(0);
    const timer = setInterval(
      () => setShown((n) => (n >= text.length ? (clearInterval(timer), n) : n + 1)),
      CHARACTER_MS,
    );
    return () => clearInterval(timer);
  }, [text, still]);

  return <>{text.slice(0, shown)}</>;
}
