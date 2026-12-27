import { NextResponse } from "next/server";
import { fail } from "@/lib/api";
import { createSession, passwordMatches, SESSION_COOKIE, SESSION_DAYS } from "@/lib/session";

const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60_000;
// Un límite global basta: hay una sola contraseña y una sola instancia.
let failures: number[] = [];

export async function POST(request: Request) {
  const now = Date.now();
  failures = failures.filter((at) => now - at < WINDOW_MS);
  if (failures.length >= MAX_FAILURES) return fail("Demasiados intentos. Espera 15 minutos.", 429);

  const body = await request.json().catch(() => null);
  if (typeof body?.password !== "string" || !passwordMatches(body.password)) {
    failures.push(now);
    return fail("La contraseña no es correcta.", 401);
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, createSession(), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_DAYS * 86_400,
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(SESSION_COOKIE);
  return response;
}
