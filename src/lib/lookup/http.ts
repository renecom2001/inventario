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
