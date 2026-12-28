import { handle } from "@/lib/api";
import { lookup } from "@/lib/lookup";
import { isItemType } from "@/lib/types";

export const GET = (request: Request) =>
  handle(async () => {
    const params = new URL(request.url).searchParams;
    const type = params.get("tipo");
    return lookup(params.get("codigo") ?? "", isItemType(type) ? type : null, params.has("otra"));
  });
