import { handle, parseId } from "@/lib/api";
import { addCopy } from "@/lib/repo";
import { asObject, parseClientId, parseCopy } from "@/lib/validate";

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const body = asObject(await request.json());
    await addCopy(parseId((await params).id), parseClientId(body.clientId), parseCopy(body.copy));
  });
