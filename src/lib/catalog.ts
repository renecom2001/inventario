import { fetchGcdSeriesIssues, GCD } from "./lookup/gcd";
import { SourceUnavailable } from "./lookup/http";
import { fetchSeriesIssues, metronConfigured } from "./lookup/metron";
import { getSeries, saveCatalog } from "./repo";
import { InputError } from "./validate";

export async function refreshCatalog(seriesId: number, options: { onlyIfMissing?: boolean } = {}): Promise<void> {
  const found = await getSeries(seriesId);
  if (!found) throw new InputError("No se encontró la serie.");
  const { catalog_at, gcd_id, metron_id } = found.series;
  if (options.onlyIfMissing && (catalog_at || (!gcd_id && !metron_id))) return;
  if (!gcd_id && !metron_id) throw new InputError("Esta serie se capturó a mano. Escanea uno de sus números o elige un rango.");

  const catalogs = [
    ...(gcd_id ? [{ name: GCD, run: () => fetchGcdSeriesIssues(gcd_id) }] : []),
    ...(metron_id && (metronConfigured() || !gcd_id) ? [{ name: "Metron", run: () => fetchSeriesIssues(metron_id) }] : []),
  ];
  const failures: string[] = [];
  for (const { name, run } of catalogs) {
    try {
      return await saveCatalog(seriesId, await run());
    } catch (error) {
      if (!(error instanceof SourceUnavailable)) throw error;
      failures.push(`${name} ${error.message}.`);
    }
  }
  throw new InputError(failures.join(" "));
}
