export class SourceUnavailable extends Error {}
/** La fuente empezó a buscar el código y lo tendrá en cerca de un minuto. */
export class SourcePending extends Error {}

const TIMEOUT_MS = 8000;

/**
 * Lee JSON. Cualquier fallo de la fuente es SourceUnavailable; un 404 es null.
 * `onError` recibe antes el código y el texto de una respuesta fallida, por si la fuente les da otro sentido.
 */
export const getJson = (url: string, headers: Record<string, string> = {}, onError?: (status: number, body: string) => void) =>
  fetchJson(url, { headers }, onError);

export const postJson = (url: string, body: string | URLSearchParams, headers: Record<string, string> = {}) =>
  fetchJson(url, { method: "POST", body, headers });

const MAX_IMAGE_BYTES = 3_000_000;

/** Descarga un JPEG. Lo que no sea una imagen de ese tipo es null. */
export async function getImage(url: string): Promise<Buffer | null> {
  let bytes: Buffer;
  try {
    const response = await fetch(url, { headers: { "User-Agent": "Scaneo/0.1" }, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
    if (response.status === 404) return null;
    if (!response.ok) throw new SourceUnavailable(`no dio la portada (error ${response.status})`);
    if (Number(response.headers.get("content-length")) > MAX_IMAGE_BYTES) return null;
    bytes = Buffer.from(await response.arrayBuffer());
  } catch (error) {
    throw error instanceof SourceUnavailable ? error : new SourceUnavailable("no dio la portada");
  }
  return bytes.length <= MAX_IMAGE_BYTES && bytes.length > 3 && bytes.readUIntBE(0, 3) === 0xffd8ff ? bytes : null;
}

async function fetchJson(url: string, init: { method?: string; body?: string | URLSearchParams; headers: Record<string, string> }, onError?: (status: number, body: string) => void): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: { Accept: "application/json", "User-Agent": "Scaneo/0.1", ...init.headers },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    throw new SourceUnavailable("no respondió");
  }
  if (!response.ok && onError) onError(response.status, await response.text().catch(() => ""));
  if (response.status === 404) return null;
  if (response.status === 429) throw new SourceUnavailable("llegó a su límite de consultas; intenta más tarde");
  if (response.status === 401 || response.status === 403) throw new SourceUnavailable("rechazó la clave de acceso");
  if (!response.ok) throw new SourceUnavailable(`respondió con error ${response.status}`);
  try {
    return await response.json();
  } catch {
    throw new SourceUnavailable("envió una respuesta que no se pudo leer");
  }
}
