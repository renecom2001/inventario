import { parseBarcode, type Barcode } from "../barcode";
import { findOwned } from "../repo";
import type { Candidate, ItemType, LookupResult } from "../types";
import { InputError } from "../validate";
import { SourceUnavailable } from "./http";
import { lookupComic } from "./metron";
import { lookupProduct, lookupVinyl } from "./products";

function sourceFor(barcode: Barcode, type: ItemType | null): { name: string; run: () => Promise<Candidate[]> } | null {
  const comicCode = barcode.main.length === 12 && barcode.addon.length === 5;
  if (type === "comic" || (type === null && comicCode)) {
    return comicCode ? { name: "Metron", run: () => lookupComic(barcode) } : null;
  }
  if (type === "vinyl") return { name: "Discogs", run: () => lookupVinyl(barcode) };
  return { name: "UPCitemdb", run: () => lookupProduct(barcode, type) };
}

export async function lookup(raw: string, type: ItemType | null): Promise<LookupResult> {
  const barcode = parseBarcode(raw);
  if (!barcode) throw new InputError("Ese código no es válido. Revisa los dígitos.");

  const base = { barcode: barcode.code, owned: await findOwned(barcode.code), candidates: [] as Candidate[] };
  if (base.owned.length > 0) return { ...base, status: "found", message: null };

  const source = sourceFor(barcode, type);
  if (!source) {
    return { ...base, status: "not_found", message: "No se leyeron los 5 dígitos pequeños junto al código. Sin ellos no se distingue el número: vuelve a escanear o escribe la serie." };
  }
  try {
    const candidates = await source.run();
    return candidates.length > 0
      ? { ...base, candidates, status: "found", message: null }
      : { ...base, status: "not_found", message: `${source.name} no tiene este código. Captura los datos a mano.` };
  } catch (error) {
    if (!(error instanceof SourceUnavailable)) throw error;
    return { ...base, status: "unavailable", message: `${source.name} ${error.message}. Puedes capturar los datos a mano.` };
  }
}
