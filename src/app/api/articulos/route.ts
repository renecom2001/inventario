import { after } from "next/server";
import { handle } from "@/lib/api";
import { refreshCatalog } from "@/lib/catalog";
import { fillCovers } from "@/lib/lookup/covers";
import { addItem } from "@/lib/repo";
import { parseNewItem } from "@/lib/validate";

export const POST = (request: Request) =>
  handle(async () => {
    const result = await addItem(parseNewItem(await request.json()));
    const { seriesId } = result;
    // La lista de números se trae después de responder, para no frenar el escaneo.
    if (seriesId !== null) after(() => refreshCatalog(seriesId, { onlyIfMissing: true }).catch((error) => console.warn("Catálogo pendiente:", error.message)));
    after(fillCovers);
    return result;
  });
