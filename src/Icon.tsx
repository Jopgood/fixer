// 16px line icons, drawn to match the mockups. One path each.
const P = {
  library: "M2.5 2.5h4v4h-4zM9.5 2.5h4v4h-4zM2.5 9.5h4v4h-4zM9.5 9.5h4v4h-4z",
  photos: "M2 3h12v10H2zM2 11l3.5-3.5 3 3 2-2L14 12",
  heart: "M8 13.5S2 9.8 2 6a3 3 0 0 1 6-1 3 3 0 0 1 6 1c0 3.8-6 7.5-6 7.5Z",
  tag: "M2 8.5V2.5h6l6 6-6 6zM5.5 4.5a1 1 0 1 0 0 2 1 1 0 1 0 0-2",
  roll: "M8 2a6 6 0 1 0 0 12A6 6 0 1 0 8 2M8 6a2 2 0 1 0 0 4 2 2 0 1 0 0-4",
  draft: "M8 2a6 6 0 1 0 0 12A6 6 0 1 0 8 2",
  folder: "M2 4.5h4l1.5 1.5H14v6.5H2z",
  camera: "M2 5h3l1.5-2h3L11 5h3v8H2zM8 6.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5",
  film: "M2 4h12v8H2zM4.5 4v8M11.5 4v8",
  calendar: "M2 3h12v11H2zM2 6.5h12M5 1.5v3M11 1.5v3",
  lens: "M8 2a6 6 0 1 0 0 12A6 6 0 1 0 8 2M8 5a3 3 0 1 0 0 6 3 3 0 1 0 0-6",
  import: "M8 2v8M5 7l3 3 3-3M2.5 11v2.5h11V11",
  rebuild: "M13 8a5 5 0 1 1-1.5-3.5M13 2v3h-3",
  close: "M3 13h10M8 3l5 6H3z",
  kit: "M3 3h10v10H3zM3 7h10M7 7v6",
  filter: "M2 4h12M4 8h8M6 12h4",
  sparkle: "M8 2l1.4 4.6L14 8l-4.6 1.4L8 14l-1.4-4.6L2 8l4.6-1.4z",
  settings: "M2 4.5h7M12 4.5h2M2 11.5h2M7 11.5h7M10.5 3v3M5.5 10v3",
  search: "M7 2.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 1 0 0-9M10.5 10.5 14 14",
} as const;

export type IconName = keyof typeof P;

export default function Icon({ n, size = 14, dashed }: { n: IconName; size?: number; dashed?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"
      strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d={P[n]} strokeDasharray={dashed ? "2 2" : undefined} />
    </svg>
  );
}
