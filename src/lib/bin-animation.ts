/** A big group shows its first few: the rest would only be hidden behind them. */
const MOST_CARDS = 12;
const DURATION = 750;

/** Photos about to be removed gather into a deck, which drops into Recently Deleted in the sidebar. */
export function dropIntoBin(ids: number[]) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const bin = document.querySelector("[data-bin]")?.getBoundingClientRect();
  if (!bin?.width || bin.right <= 0) return;

  const cards = ids
    .flatMap((id) => {
      const photo = document.querySelector<HTMLImageElement>(`[data-tile="${id}"] img`);
      return photo ? { photo, box: photo.getBoundingClientRect() } : [];
    })
    .filter(({ box }) => box.bottom > 0 && box.top < innerHeight)
    .slice(0, MOST_CARDS);
  const middle = (along: (box: DOMRect) => number) =>
    cards.reduce((sum, { box }) => sum + along(box), 0) / cards.length;
  const deck = { x: middle((box) => box.x + box.width / 2), y: middle((box) => box.y + box.height / 2) };

  cards.forEach(({ photo, box }, index) => {
    const card = photo.cloneNode() as HTMLImageElement;
    card.className = "pointer-events-none fixed z-50 rounded object-cover shadow-lg";
    card.loading = "eager";
    card.decoding = "sync";
    Object.assign(card.style, {
      left: `${box.x}px`,
      top: `${box.y}px`,
      width: `${box.width}px`,
      height: `${box.height}px`,
    });
    document.body.append(card);

    const at = (x: number, y: number, width: number, turn: number) =>
      `translate(${x - box.x - box.width / 2}px, ${y - box.y - box.height / 2}px) scale(${width / box.width}) rotate(${turn}deg)`;
    const turn = (index - (cards.length - 1) / 2) * 4;
    const gathered = at(deck.x, deck.y, 150, turn);
    const animation = card.animate(
      [
        { transform: "none", easing: "ease-out" },
        { transform: gathered, offset: 0.4 },
        { transform: gathered, offset: 0.5, opacity: 1, easing: "ease-in" },
        { transform: at(bin.x + 16, bin.y + bin.height / 2, 14, 0), opacity: 0.3 },
      ],
      { duration: DURATION, fill: "forwards" },
    );
    animation.onfinish = animation.oncancel = () => card.remove();
  });
}
