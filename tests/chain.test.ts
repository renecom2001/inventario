import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { lookup } from "../src/lib/lookup";

vi.mock("../src/lib/repo", () => ({ findOwned: async () => [] }));

let replies: Record<string, { status?: number; body: unknown }>;
let hosts: string[];
beforeEach(() => {
  hosts = [];
  process.env.SCANDEX_TOKEN = "clave";
  process.env.RETAILERAPI_KEY = "tiendas";
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const { host } = new URL(url);
    hosts.push(host);
    if (host.startsWith("scandex")) expect(new Headers(init.headers).get("authorization")).toBe("clave");
    const { status = 200, body } = replies[host] ?? { status: 404, body: {} };
    return new Response(JSON.stringify(body), { status });
  });
});
afterEach(() => vi.unstubAllGlobals());

const PS5 = "0711719577966";
const limited = { "api.upcitemdb.com": { status: 429, body: {} } };

it("un juego se identifica en ScanDex sin gastar el cupo de UPCitemdb", async () => {
  replies = { "scandex.gamery.app": { body: { id: 1, igdb_metadata: { id: 2, name: "God of War Ragnarök", platform: { id: 167, name: "PlayStation 5" } } } } };
  const { candidates } = await lookup(PS5, "videogame");
  expect(candidates[0]).toMatchObject({ type: "videogame", title: "God of War Ragnarök", grouping: "PlayStation 5", source: "scandex", note: null });
  expect(hosts).toEqual(["scandex.gamery.app"]);
});

it("si UPCitemdb está en su límite, responde la siguiente fuente", async () => {
  replies = { ...limited, "scandex.gamery.app": { body: { status: "unmatched", igdb_metadata: null } }, "myproduct.guru": { body: { found: true, name: "Astro Bot PS5", brand: "Sony", web_url: "https://myproduct.guru/p/1" } } };
  const result = await lookup(PS5, "videogame");
  expect(result).toMatchObject({ status: "found", candidates: [{ title: "Astro Bot PS5", grouping: "PlayStation 5", source: "productguru", sourceUrl: "https://myproduct.guru/p/1" }] });
  expect(result.candidates[0]!.note).not.toBeNull();
});

it("si nadie lo tiene, distingue desconocido de sin respuesta", async () => {
  replies = {};
  expect(await lookup(PS5, "lego")).toMatchObject({ status: "not_found", message: expect.stringContaining("no está en las fuentes gratuitas") });
  replies = { ...limited, "myproduct.guru": { body: { found: false } } };
  const { status, message } = await lookup(PS5, "lego");
  expect(status).toBe("unavailable");
  expect(message).not.toContain("UPCitemdb");
  replies = { "scandex.gamery.app": { status: 401, body: {} } };
  expect((await lookup(PS5, "videogame")).message).toContain("ScanDex rechazó la clave");
});

it("un cómic no gasta consultas en fuentes de productos", async () => {
  process.env.METRON_TOKEN = "m";
  replies = {};
  await lookup("75960609558200111", null);
  expect(new Set(hosts)).toEqual(new Set(["www.comics.org", "metron.cloud"]));
});

const FC27 = "014633385915";
const stores = (body: unknown, status = 200) => ({ ...limited, "api.retailerapi.com": { status, body } });

it("un lanzamiento reciente llega de las tiendas con nombre y consola limpios", async () => {
  replies = stores({ title: "EA SPORTS FC 27 - PlayStation 5", brand: "Electronic Arts", upc: FC27, categories: ["Video Games"] });
  expect(await lookup(FC27, "videogame")).toMatchObject({ status: "found", candidates: [{ title: "EA SPORTS FC 27", grouping: "PlayStation 5", barcode: FC27, source: "retailerapi", note: null }] });
});

it("descarta un producto de tienda con otro código", async () => {
  replies = stores({ title: "Olla", upc: "012345678905" });
  expect((await lookup(FC27, "videogame")).candidates).toEqual([]);
});

it("propone lo que la tienda no confirma, con un aviso", async () => {
  replies = stores({ title: "EA SPORTS FC 27 - PlayStation 5", upc: null, identity: { state: "unconfirmed" } });
  const { candidates } = await lookup(FC27, "videogame");
  expect(candidates).toMatchObject([{ title: "EA SPORTS FC 27" }]);
  expect(candidates[0]!.note).toContain("no confirmó");
});

it("cuenta qué respondió cada fuente", async () => {
  replies = stores({ error: "not_found" }, 404);
  expect((await lookup(FC27, "videogame")).trace).toEqual([
    { source: "ScanDex", answer: "no tiene este código" },
    { source: "UPCitemdb", answer: "llegó a su límite de consultas; intenta más tarde" },
    { source: "ProductGuru", answer: "no tiene este código" },
    { source: "RetailerAPI", answer: "no tiene este código" },
  ]);
});

it("si las tiendas siguen buscando, se repite solo esa consulta", async () => {
  replies = stores({ error: { code: "scrape_pending" } }, 404);
  expect(await lookup(FC27, "videogame")).toMatchObject({ status: "searching", candidates: [] });
  hosts = [];
  await lookup(FC27, "videogame", true);
  expect(hosts).toEqual(["api.retailerapi.com"]);
});
