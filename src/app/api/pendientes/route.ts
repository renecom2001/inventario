import { handle } from "@/lib/api";
import { parseBarcode } from "@/lib/barcode";
import { deletePending, savePending } from "@/lib/repo";
import { isItemType } from "@/lib/types";
import { asObject, InputError } from "@/lib/validate";

function barcodeOf(value: unknown): string {
  const parsed = typeof value === "string" ? parseBarcode(value) : null;
  if (!parsed) throw new InputError("Ese código no es válido.");
  return parsed.code;
}

export const POST = (request: Request) =>
  handle(async () => {
    const body = asObject(await request.json());
    const reason = typeof body.reason === "string" ? body.reason.slice(0, 300) : "Sin identificar.";
    await savePending(barcodeOf(body.barcode), isItemType(body.type) ? body.type : null, reason);
  });

export const DELETE = (request: Request) =>
  handle(async () => deletePending(barcodeOf(new URL(request.url).searchParams.get("codigo"))));
