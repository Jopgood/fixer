import { convertFileSrc } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { preview, type Asset } from "./api";

/** One photo, large. Shows the thumbnail at once, then the screen-sized preview when it's ready. */
export default function Loupe({ a, className = "loupe" }: { a: Asset; className?: string }) {
  const [big, setBig] = useState<{ id: number; src: string } | null>(null);
  useEffect(() => {
    let live = true;
    preview(a.id).then((p) => live && setBig({ id: a.id, src: convertFileSrc(p) })).catch(() => {});
    return () => { live = false; };
  }, [a.id]);
  const src = big?.id === a.id ? big.src : a.thumb && convertFileSrc(a.thumb);
  return <div className={className}>{src && <img src={src} alt={a.title || a.originalFilename} draggable={false} />}</div>;
}
