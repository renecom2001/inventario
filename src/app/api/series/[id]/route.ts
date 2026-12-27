import { handle, parseId } from "@/lib/api";
import { refreshCatalog } from "@/lib/catalog";
import { setGoal } from "@/lib/repo";
import { InputError, parseGoal } from "@/lib/validate";

type Context = { params: Promise<{ id: string }> };

/** Guarda el rango que se quiere completar. */
export const PATCH = (request: Request, { params }: Context) =>
  handle(async () => {
    const { from, to } = parseGoal(await request.json());
    if (!(await setGoal(parseId((await params).id), from, to))) throw new InputError("No se encontró la serie.");
  });

/** Vuelve a traer la lista de números publicados. */
export const POST = (_request: Request, { params }: Context) =>
  handle(async () => refreshCatalog(parseId((await params).id)));
