import { fail, handle, parseId } from "@/lib/api";
import { deletePhoto, readPhoto, savePhoto } from "@/lib/photos";

type Context = { params: Promise<{ id: string }> };

export const GET = (_request: Request, { params }: Context) =>
  handle(async () => {
    const jpeg = await readPhoto(parseId((await params).id));
    if (!jpeg) return fail("Este artículo no tiene foto.", 404);
    // La dirección cambia con cada foto nueva, así que el celular puede conservar esta.
    return new Response(new Uint8Array(jpeg), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=31536000, immutable" } });
  });

export const PUT = (request: Request, { params }: Context) =>
  handle(async () => savePhoto(parseId((await params).id), Buffer.from(await request.arrayBuffer())));

export const DELETE = (_request: Request, { params }: Context) =>
  handle(async () => deletePhoto(parseId((await params).id)));
