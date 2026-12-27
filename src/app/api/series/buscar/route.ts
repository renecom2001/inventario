import { handle } from "@/lib/api";
import { SourceUnavailable } from "@/lib/lookup/http";
import { searchSeries } from "@/lib/lookup/metron";
import { InputError } from "@/lib/validate";

export const GET = (request: Request) =>
  handle(async () => {
    const name = new URL(request.url).searchParams.get("nombre")?.trim() ?? "";
    if (name.length < 2) throw new InputError("Escribe al menos dos letras de la serie.");
    try {
      return { series: await searchSeries(name) };
    } catch (error) {
      if (error instanceof SourceUnavailable) throw new InputError(`Metron ${error.message}. Puedes escribir la serie a mano.`);
      throw error;
    }
  });
