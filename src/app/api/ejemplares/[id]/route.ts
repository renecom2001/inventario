import { handle, parseId } from "@/lib/api";
import { deleteCopy } from "@/lib/repo";
import { InputError } from "@/lib/validate";

export const DELETE = (_request: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const result = await deleteCopy(parseId((await params).id));
    if (!result) throw new InputError("Ese ejemplar ya no existe.");
    return result;
  });
