import { parseBarcode, type Barcode } from "../barcode";
import { findOwned } from "../repo";
import type { Candidate, ItemType, LookupResult } from "../types";
import { InputError } from "../validate";
import { SourceUnavailable } from "./http";
import { lookupComic } from "./metron";
import { lookupGame, lookupGeneral, lookupProduct, lookupVinyl } from "./products";

interface Source { name: string; run: () => Promise<Candidate[]> }

/** Las fuentes gratuitas que pueden conocer el código, de la más precisa a la más general. */
function sourcesFor(barcode: Barcode, type: ItemType | null): Source[] {
  const comicCode = barcode.main.length === 12 && barcode.addon.length === 5;
  if (type === "comic" || (type === null && comicCode)) {
    return comicCode ? [{ name: "Metron", run: () => lookupComic(barcode) }] : [];
  }
  const sources: Source[] = [
    { name: "UPCitemdb", run: () => lookupProduct(barcode, type) },
    { name: "ProductGuru", run: () => lookupGeneral(barcode, type) },
  ];
  if (type === "vinyl") sources.unshift({ name: "Discogs", run: () => lookupVinyl(barcode) });
  if (type === "videogame" || type === null) sources.unshift({ name: "ScanDex", run: () => lookupGame(barcode) });
  return sources;
}

export async function lookup(raw: string, type: ItemType | null): Promise<LookupResult> {
  const barcode = parseBarcode(raw);
  if (!barcode) throw new InputError("Ese código no es válido. Revisa los dígitos.");

  const base = { barcode: barcode.code, owned: await findOwned(barcode.code), candidates: [] as Candidate[] };
  if (base.owned.length > 0) return { ...base, status: "found", message: null };

  const sources = sourcesFor(barcode, type);
  if (sources.length === 0) {
    return { ...base, status: "not_found", message: "No se leyeron los 5 dígitos pequeños junto al código. Sin ellos no se distingue el número: vuelve a escanear o escribe la serie." };
  }

  // Una fuente caída o sin cupo no detiene la búsqueda: responde la siguiente.
  const failures: string[] = [];
  for (const source of sources) {
    try {
      const candidates = await source.run();
      if (candidates.length > 0) return { ...base, candidates, status: "found", message: null };
    } catch (error) {
      if (!(error instanceof SourceUnavailable)) throw error;
      failures.push(`${source.name} ${error.message}`);
    }
  }
  const names = sources.map((s) => s.name);
  if (failures.length === 0) {
    return { ...base, status: "not_found", message: `${new Intl.ListFormat("es", { type: "disjunction" }).format(names)} no ${names.length > 1 ? "tienen" : "tiene"} este código. Captura los datos a mano.` };
  }
  const intro = failures.length < sources.length ? "Las fuentes que respondieron no tienen este código. " : "";
  return { ...base, status: "unavailable", message: `${intro}${failures.join(". ")}. Puedes capturar los datos a mano.` };
}
