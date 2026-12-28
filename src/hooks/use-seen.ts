import { useEffect, useState, type RefObject } from "react";

/** Long enough that scrolling past doesn't count. */
const DWELL_MS = 120;

/** Whether `ref`'s element has stayed on screen for a moment. */
export function useSeen(ref: RefObject<HTMLElement | null>): boolean {
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (seen || !ref.current) return;
    let timer: number | undefined;
    const observer = new IntersectionObserver((entries) => {
      window.clearTimeout(timer);
      if (entries.at(-1)?.isIntersecting) timer = window.setTimeout(() => setSeen(true), DWELL_MS);
    });
    observer.observe(ref.current);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [ref, seen]);

  return seen;
}
