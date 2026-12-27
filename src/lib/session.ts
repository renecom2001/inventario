import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "scaneo_session";
export const SESSION_DAYS = 90;

function secret(): string {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("SESSION_SECRET debe tener al menos 32 caracteres");
  return value;
}

// La contraseña forma parte de la firma: al cambiarla se cierran todas las sesiones.
const sign = (expires: string) =>
  createHmac("sha256", secret()).update(`${expires}.${process.env.APP_PASSWORD ?? ""}`).digest("hex");

const digest = (value: string) => createHash("sha256").update(value).digest();
const equal = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

export function passwordMatches(attempt: string): boolean {
  const password = process.env.APP_PASSWORD;
  if (!password || password.length < 8) throw new Error("APP_PASSWORD debe tener al menos 8 caracteres");
  return equal(attempt, password);
}

export function createSession(now = Date.now()): string {
  const expires = String(now + SESSION_DAYS * 86_400_000);
  return `${expires}.${sign(expires)}`;
}

export function sessionValid(token: string | undefined, now = Date.now()): boolean {
  const [expires, signature] = token?.split(".") ?? [];
  if (!expires || !signature || !/^\d+$/.test(expires)) return false;
  return equal(signature, sign(expires)) && Number(expires) > now;
}
