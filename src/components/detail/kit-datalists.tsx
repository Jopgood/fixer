import { useKit } from "@/lib/api/kit";
import { FILM_FORMATS } from "@/lib/film";
import { gearName, KIT_LISTS, stockName } from "@/lib/kit";

/** The `<datalist>`s behind KIT_LISTS, rendered once in the panel. */
export function KitDatalists() {
  const kit = useKit();

  return (
    <>
      <datalist id={KIT_LISTS.stocks}>
        {kit.stocks.map((stock, i) => (
          <option key={i} value={stockName(stock)} />
        ))}
      </datalist>
      <datalist id={KIT_LISTS.cameras}>
        {kit.cameras.map((gear, i) => (
          <option key={i} value={gearName(gear)} />
        ))}
      </datalist>
      <datalist id={KIT_LISTS.lenses}>
        {kit.lenses.map((gear, i) => (
          <option key={i} value={gearName(gear)} />
        ))}
      </datalist>
      <datalist id={KIT_LISTS.formats}>
        {FILM_FORMATS.map((format) => (
          <option key={format} value={format} />
        ))}
      </datalist>
    </>
  );
}
