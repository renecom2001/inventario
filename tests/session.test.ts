import { expect, it } from "vitest";
import { createSession, passwordMatches, sessionValid } from "../src/lib/session";

it("firma, vence y se invalida al cambiar la contraseña", () => {
  process.env.SESSION_SECRET = "x".repeat(32);
  process.env.APP_PASSWORD = "una-clave-larga";
  const token = createSession(0);
  expect(sessionValid(token, 1000)).toBe(true);
  expect(sessionValid(token, 91 * 86_400_000)).toBe(false);
  expect(sessionValid(token.replace(/^\d+/, "99999999999999"), 1000)).toBe(false);
  expect(sessionValid(undefined)).toBe(false);
  expect(passwordMatches("una-clave-larga")).toBe(true);
  expect(passwordMatches("otra")).toBe(false);
  process.env.APP_PASSWORD = "otra-clave-larga";
  expect(sessionValid(token, 1000)).toBe(false);
});
