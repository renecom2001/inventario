/** Llama a la API de la app. Lanza un Error con un mensaje que se puede mostrar. */
export async function request<T = unknown>(path: string, method = "GET", body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": body instanceof Blob ? body.type : "application/json" },
      body: body === undefined || body instanceof Blob ? body : JSON.stringify(body),
    });
  } catch {
    throw new Error("Sin conexión. Revisa tu internet e intenta de nuevo.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? "Algo falló. Intenta de nuevo.");
  return data as T;
}

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : "Algo falló. Intenta de nuevo.");
