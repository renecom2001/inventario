import { parseBarcode } from "../barcode";
import type { Candidate } from "../types";
import { GCD, lookupComicInGcd } from "./gcd";
import { SourcePending, SourceUnavailable } from "./http";
import { lookupComic } from "./metron";
import { lookupGame, lookupGeneral, lookupProduct, lookupStores, lookupVinyl } from "./products";

/** EA Sports FC 27 de PS5: un lanzamiento reciente muestra también hasta dónde llega cada fuente. */
const PRODUCT = parseBarcode("014633385915")!;
/** Portada principal de un cómic, que se resuelve sin buscar variantes. */
const COMIC = parseBarcode("75960609558200111")!;

const RETRY_MS = 60_000;

const CHECKS: { name: string; run: () => Promise<Candidate[]> }[] = [
  { name: "ScanDex", run: () => lookupGame(PRODUCT) },
  { name: "UPCitemdb", run: () => lookupProduct(PRODUCT, "videogame") },
  { name: "ProductGuru", run: () => lookupGeneral(PRODUCT, "videogame") },
  { name: "RetailerAPI", run: () => lookupStores(PRODUCT, "videogame") },
  { name: GCD, run: () => lookupComicInGcd(COMIC) },
  { name: "Metron", run: () => lookupComic(COMIC) },
  { name: "Discogs", run: () => lookupVinyl(PRODUCT) },
];

/** Consulta una vez cada fuente y escribe en los logs si se conectó. Nunca escribe claves ni detiene la app. */
export async function checkSources(retryMs = RETRY_MS): Promise<void> {
  await Promise.all(CHECKS.map(async ({ name, run }) => {
    const report = (state: string) => console.log(`[fuentes] ${name}: ${state}`);
    const attempt = async (last: boolean): Promise<void> => {
      try {
        const [found] = await run();
        report(found ? `conectada, reconoció "${found.title}"` : "conectada, no tiene el código de prueba");
      } catch (error) {
        if (error instanceof SourcePending) {
          report(last ? "conectada, no terminó de buscar el código de prueba" : "conectada, está buscando el código de prueba");
          if (last) return;
          await new Promise((resolve) => setTimeout(resolve, retryMs));
          return attempt(true);
        }
        report(`NO DISPONIBLE, ${error instanceof SourceUnavailable ? error.message : "falló al leer la respuesta"}`);
      }
    };
    await attempt(false);
  }));
}
