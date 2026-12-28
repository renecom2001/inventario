import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, sessionValid } from "./session";
import { InputError } from "./validate";

export const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

async function signedIn(): Promise<boolean> {
  return sessionValid((await cookies()).get(SESSION_COOKIE)?.value);
}

/** Para páginas. Repite la revisión de proxy.ts, que no debe ser la única barrera. */
export async function requireSession(): Promise<void> {
  if (!(await signedIn())) redirect("/entrar");
}

/** Para rutas de API: revisa la sesión y convierte los errores en respuestas legibles. `work` puede devolver su propia Response. */
export async function handle(work: () => Promise<unknown>): Promise<Response> {
  if (!(await signedIn())) return fail("Tu sesión terminó. Vuelve a entrar.", 401);
  try {
    const result = await work();
    return result instanceof Response ? result : NextResponse.json(result ?? { ok: true });
  } catch (error) {
    if (error instanceof InputError || error instanceof SyntaxError) {
      return fail(error instanceof InputError ? error.message : "Datos no válidos.", 400);
    }
    console.error(error);
    return fail("Algo falló al guardar o leer. Intenta de nuevo.", 500);
  }
}

export function parseId(value: string): number {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw new InputError("Datos no válidos.");
  return id;
}
