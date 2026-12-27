import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, sessionValid } from "./lib/session";

const PUBLIC = new Set(["/entrar", "/api/entrar", "/api/salud"]);

/** Todo es privado salvo la pantalla de acceso, la prueba de salud y los archivos estáticos. */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC.has(pathname) || sessionValid(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 });
  const login = request.nextUrl.clone();
  login.pathname = "/entrar";
  login.search = "";
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icon.svg|icon-192.png|icon-512.png|apple-icon.png|manifest.webmanifest|zxing_reader.wasm).*)"],
};
