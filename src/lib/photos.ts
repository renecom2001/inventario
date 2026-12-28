import { rows } from "./db";
import { InputError } from "./validate";

const MAX_BYTES = 3_000_000;

export async function savePhoto(itemId: number, jpeg: Buffer): Promise<void> {
  // La app siempre envía JPEG ya reducido; cualquier otra cosa no se guarda ni se sirve como imagen.
  if (jpeg.length < 4 || jpeg.readUIntBE(0, 3) !== 0xffd8ff) throw new InputError("Ese archivo no es una foto que se pueda guardar.");
  if (jpeg.length > MAX_BYTES) throw new InputError("La foto es demasiado grande.");
  const saved = await rows(
    `INSERT INTO photos (item_id, jpeg) SELECT id, $2 FROM items WHERE id = $1
     ON CONFLICT (item_id) DO UPDATE SET jpeg = excluded.jpeg, own = true, updated_at = now() RETURNING item_id`,
    [itemId, jpeg],
  );
  if (saved.length === 0) throw new InputError("Ese artículo ya no existe.");
}

export async function readPhoto(itemId: number): Promise<Buffer | null> {
  const [photo] = await rows<{ jpeg: Buffer }>("SELECT jpeg FROM photos WHERE item_id = $1", [itemId]);
  return photo?.jpeg ?? null;
}

export async function deletePhoto(itemId: number): Promise<void> {
  const removed = await rows("DELETE FROM photos WHERE item_id = $1 AND own RETURNING item_id", [itemId]);
  // Al quitar la foto propia vuelve a hacer falta la portada.
  if (removed.length > 0) await rows("UPDATE items SET cover_retry_at = now() WHERE id = $1 AND image_url IS NULL", [itemId]);
}

/** Guarda la portada que dio una fuente, sin tocar la foto de la persona. */
export async function saveCover(itemId: number, jpeg: Buffer): Promise<void> {
  await rows("INSERT INTO photos (item_id, jpeg, own) SELECT id, $2, false FROM items WHERE id = $1 ON CONFLICT (item_id) DO NOTHING", [itemId, jpeg]);
}
