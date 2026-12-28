import { handle } from "@/lib/api";
import { GCD, searchGcdSeries } from "@/lib/lookup/gcd";
import { SourceUnavailable } from "@/lib/lookup/http";
import { metronConfigured, searchSeries } from "@/lib/lookup/metron";
import { InputError } from "@/lib/validate";

export const GET = (request: Request) =>
  handle(async () => {
    const name = new URL(request.url).searchParams.get("nombre")?.trim() ?? "";
    if (name.length < 2) throw new InputError("Escribe al menos dos letras de la serie.");
    const failures: string[] = [];
    for (const { source, run } of [{ source: GCD, run: searchGcdSeries }, ...(metronConfigured() ? [{ source: "Metron", run: searchSeries }] : [])]) {
      try {
        const series = await run(name);
        if (series.length > 0) return { series };
      } catch (error) {
        if (!(error instanceof SourceUnavailable)) throw error;
        failures.push(`${source} ${error.message}.`);
      }
    }
    if (failures.length > 0) throw new InputError(`${failures.join(" ")} Puedes escribir la serie a mano.`);
    return { series: [] };
  });
