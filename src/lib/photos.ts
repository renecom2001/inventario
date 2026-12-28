import { rows } from "./db";
import { InputError } from "./validate";

const MAX_BYTES = 3_000_000;

export async function savePhoto(itemId: number, jpeg: Buffer): Promise<void> {
  // La app siempre envía JPEG ya reducido; cualquier otra cosa no se guarda ni se sirve como imagen.
  if (jpeg.length < 4 || jpeg.readUIntBE(0, 3) !== 0xffd8ff) throw new InputError("Ese archivo no es una foto que se pueda guardar.");
  if (jpeg.length > MAX_BYTES) throw new InputError("La foto es demasiado grande.");
  const saved = await rows(
    `INSERT INTO photos (item_id, jpeg) SELECT id, $2 FROM items WHERE id = $1
     ON CONFLICT (item_id) DO UPDATE SET jpeg = excluded.jpeg, updated_at = now() RETURNING item_id`,
    [itemId, jpeg],
  );
  if (saved.length === 0) throw new InputError("Ese artículo ya no existe.");
}

export async function readPhoto(itemId: number): Promise<Buffer | null> {
  const [photo] = await rows<{ jpeg: Buffer }>("SELECT jpeg FROM photos WHERE item_id = $1", [itemId]);
  return photo?.jpeg ?? null;
}

export async function deletePhoto(itemId: number): Promise<void> {
  await rows("DELETE FROM photos WHERE item_id = $1", [itemId]);
}
