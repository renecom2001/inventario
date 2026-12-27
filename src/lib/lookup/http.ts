export class SourceUnavailable extends Error {}

const TIMEOUT_MS = 8000;

/** GET de JSON. Cualquier fallo de la fuente es SourceUnavailable; un 404 es null. */
export async function getJson(url: string, headers: Record<string, string> = {}): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": "Scaneo/0.1", ...headers },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    throw new SourceUnavailable("no respondió");
  }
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
