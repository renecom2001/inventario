import { SourceUnavailable } from "./lookup/http";
import { fetchSeriesIssues } from "./lookup/metron";
import { getSeries, saveCatalog } from "./repo";
import { InputError } from "./validate";

export async function refreshCatalog(seriesId: number, options: { onlyIfMissing?: boolean } = {}): Promise<void> {
  const found = await getSeries(seriesId);
  if (!found) throw new InputError("No se encontró la serie.");
  if (options.onlyIfMissing && (found.series.catalog_at || !found.series.metron_id)) return;
  if (!found.series.metron_id) throw new InputError("Esta serie se capturó a mano. Escanea uno de sus números o elige un rango.");
  try {
    await saveCatalog(seriesId, await fetchSeriesIssues(found.series.metron_id));
  } catch (error) {
    if (error instanceof SourceUnavailable) throw new InputError(`Metron ${error.message}.`);
    throw error;
  }
}
