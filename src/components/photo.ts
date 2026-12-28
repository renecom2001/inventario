import { request } from "./request";

const MAX_SIDE = 1100;

/** Reduce la foto en el celular: pesa unos 150 KB en lugar de varios MB. */
export async function shrinkPhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("No se pudo leer esa foto. Prueba con otra."); });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No se pudo preparar la foto. Prueba con otra."))), "image/jpeg", 0.82));
}

export const uploadPhoto = (itemId: number, photo: Blob) => request(`/api/articulos/${itemId}/foto`, "PUT", photo);
