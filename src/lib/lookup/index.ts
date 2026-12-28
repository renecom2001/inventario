import { parseBarcode, type Barcode } from "../barcode";
import { findOwned } from "../repo";
import type { Candidate, ItemType, LookupResult } from "../types";
import { InputError } from "../validate";
import { GCD, lookupComicInGcd } from "./gcd";
import { SourcePending, SourceUnavailable } from "./http";
import { lookupComic, metronConfigured } from "./metron";
import { lookupGame, lookupGeneral, lookupProduct, lookupStores, lookupVinyl } from "./products";

const STORES = "RetailerAPI";

interface Source { name: string; run: () => Promise<Candidate[]> }

/** Las fuentes gratuitas que pueden conocer el código, de la más precisa a la más general. */
function sourcesFor(barcode: Barcode, type: ItemType | null): Source[] {
  const comicCode = barcode.main.length === 12 && barcode.addon.length === 5;
  if (type === "comic" || (type === null && comicCode)) {
    if (!comicCode) return [];
    return [{ name: GCD, run: () => lookupComicInGcd(barcode) }, ...(metronConfigured() ? [{ name: "Metron", run: () => lookupComic(barcode) }] : [])];
  }
  const sources: Source[] = [
    { name: "UPCitemdb", run: () => lookupProduct(barcode, type) },
    { name: "ProductGuru", run: () => lookupGeneral(barcode, type) },
  ];
  sources.push({ name: STORES, run: () => lookupStores(barcode, type) });
  if (type === "vinyl") sources.unshift({ name: "Discogs", run: () => lookupVinyl(barcode) });
  if (type === "videogame" || type === null) sources.unshift({ name: "ScanDex", run: () => lookupGame(barcode) });
  return sources;
}

/** `again` repite solo la fuente que quedó buscando, sin volver a gastar el cupo de las demás. */
export async function lookup(raw: string, type: ItemType | null, again = false): Promise<LookupResult> {
  const barcode = parseBarcode(raw);
  if (!barcode) throw new InputError("Ese código no es válido. Revisa los dígitos.");

  const base = { barcode: barcode.code, owned: await findOwned(barcode.code), candidates: [] as Candidate[], trace: [] as LookupResult["trace"] };
  if (base.owned.length > 0) return { ...base, status: "found", message: null };

  const sources = sourcesFor(barcode, type).filter((source) => !again || source.name === STORES);
  if (sources.length === 0) {
    return { ...base, status: "not_found", message: "No se leyeron los 5 dígitos pequeños junto al código. Sin ellos no se distingue el número: vuelve a escanear o escribe la serie." };
  }

  // Una fuente caída o sin cupo no detiene la búsqueda: responde la siguiente.
  const failures: string[] = [];
  for (const source of sources) {
    try {
      const candidates = await source.run();
      base.trace.push({ source: source.name, answer: candidates.length > 0 ? "lo encontró" : "no tiene este código" });
      if (candidates.length > 0) return { ...base, candidates, status: "found", message: null };
    } catch (error) {
      base.trace.push({ source: source.name, answer: error instanceof SourcePending ? "sigue buscando" : error instanceof SourceUnavailable ? error.message : "falló" });
      if (error instanceof SourcePending) return { ...base, status: "searching", message: "Las tiendas aún estaban buscando este código. Ábrelo de nuevo para completarlo." };
      if (!(error instanceof SourceUnavailable)) throw error;
      failures.push(`${source.name} ${error.message}`);
    }
  }
  console.warn(`[fuentes] Código ${barcode.code} sin resultado. ${base.trace.map(({ source, answer }) => `${source}: ${answer}`).join(". ")}`);

  if (sources[0]!.name === GCD) {
    const reason = failures.join(". ") || "Los catálogos de cómics no tienen este código";
    return { ...base, status: failures.length > 0 ? "unavailable" : "not_found", message: `${reason}. Puedes capturar los datos a mano.` };
  }
  const message = failures.length === sources.length
    ? "Las fuentes no respondieron. Completa los datos: se guardan con su código y la próxima vez la app lo reconoce."
    : "Este código no está en las fuentes gratuitas. Completa los datos: se guardan con su código y la próxima vez la app lo reconoce.";
  // Lo único que la persona puede arreglar es una clave que falta o que no sirve.
  const badKey = failures.filter((failure) => failure.includes("clave"));
  return { ...base, status: failures.length > 0 ? "unavailable" : "not_found", message: [message, ...badKey.map((failure) => `${failure}.`)].join(" ") };
}
