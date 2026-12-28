import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { checkSources } from "../src/lib/lookup/check";

let lines: string[];
beforeEach(() => {
  lines = [];
  vi.spyOn(console, "log").mockImplementation((line: string) => { lines.push(line); });
  process.env.SCANDEX_TOKEN = "secreto-scandex";
  process.env.RETAILERAPI_KEY = "secreto-tiendas";
  delete process.env.METRON_TOKEN;
  delete process.env.DISCOGS_TOKEN;
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("dice en los logs qué fuente se conectó, sin mostrar claves", async () => {
  let storeCalls = 0;
  vi.stubGlobal("fetch", async (url: string) => {
    const { host } = new URL(url);
    if (host.startsWith("scandex")) return Response.json({}, { status: 401 });
    if (host === "api.upcitemdb.com") return Response.json({}, { status: 429 });
    if (host === "www.comics.org") return Response.json({}, { status: 403 });
    if (host === "myproduct.guru") throw new Error("red");
    return storeCalls++ === 0
      ? Response.json({ error: "scrape_pending" }, { status: 404 })
      : Response.json({ title: "EA SPORTS FC 27 - PlayStation 5", upc: "014633385915" });
  });
  await checkSources(0);
  expect([...lines].sort()).toEqual([
    "[fuentes] Discogs: NO DISPONIBLE, no tiene clave configurada",
    "[fuentes] Grand Comics Database: NO DISPONIBLE, bloqueó la conexión",
    "[fuentes] Metron: NO DISPONIBLE, no tiene clave configurada",
    "[fuentes] ProductGuru: NO DISPONIBLE, no respondió",
    "[fuentes] RetailerAPI: conectada, está buscando el código de prueba",
    '[fuentes] RetailerAPI: conectada, reconoció "EA SPORTS FC 27"',
    "[fuentes] ScanDex: NO DISPONIBLE, rechazó la clave de acceso",
    "[fuentes] UPCitemdb: NO DISPONIBLE, llegó a su límite de consultas; intenta más tarde",
  ]);
  expect(lines.join()).not.toContain("secreto");
});

it("un código desconocido también cuenta como conexión", async () => {
  vi.stubGlobal("fetch", async () => Response.json({}, { status: 404 }));
  await checkSources(0);
  expect(lines).toContain("[fuentes] RetailerAPI: conectada, no tiene el código de prueba");
});
