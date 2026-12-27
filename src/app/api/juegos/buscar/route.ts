import { handle } from "@/lib/api";
import { SourceUnavailable } from "@/lib/lookup/http";
import { searchGames } from "@/lib/lookup/wikidata";
import { InputError } from "@/lib/validate";

export const GET = (request: Request) =>
  handle(async () => {
    const name = new URL(request.url).searchParams.get("nombre")?.trim().slice(0, 100) ?? "";
    if (name.length < 2) throw new InputError("Escribe al menos dos letras del juego.");
    try {
      return { games: await searchGames(name) };
    } catch (error) {
      if (error instanceof SourceUnavailable) throw new InputError(`El catálogo de juegos ${error.message}. Puedes escribir los datos a mano.`);
      throw error;
    }
  });
