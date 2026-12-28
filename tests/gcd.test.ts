import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { parseBarcode } from "../src/lib/barcode";
import { fetchGcdDetails, fetchGcdSeriesIssues, lookupComicInGcd, searchGcdSeries } from "../src/lib/lookup/gcd";

let calls: { url: URL; auth: string | null }[];
let respond: (url: URL) => unknown;
beforeEach(() => {
  calls = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push({ url: new URL(url), auth: new Headers(init.headers).get("authorization") });
    const body = respond(new URL(url));
    return typeof body === "number" ? new Response("", { status: body }) : Response.json(body);
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

// Datos reales de Superman (2016) #1.
const main = {
  id: 1581806, series: { id: 103084, name: "Superman" }, number: "1", variant_name: "Patrick Gleason / Mick Gray Cover", variant_of: null,
  key_date: "2016-08-00", barcode: "76194134192700111", cover_url: "https://files1.comics.org/a.jpg?verify=1",
};
const variant = { ...main, id: 1582849, variant_name: "Kenneth Rocafort Cover", variant_of: 1581806, barcode: "76194134192700121" };
const series = { id: 103084, name: "Superman", year_began: 2016, publisher: { id: 54, name: "DC" }, publication_type: "magazine", issue_count: 45 };
const page = (results: unknown[], next: string | null = null) => ({ count: results.length, next, previous: null, results });
const catalog = (url: URL) =>
  url.pathname === "/api/v2/series/103084/" ? series : page([main, variant].filter(({ barcode }) => barcode === url.searchParams.get("barcode")));

it("identifica la portada principal y sus variantes por código, sin clave", async () => {
  respond = catalog;
  expect(await lookupComicInGcd(parseBarcode("76194134192700111")!)).toMatchObject([{
    title: "Superman #1", grouping: "DC", year: 2016, variant: "", note: null, imageUrl: main.cover_url,
    sourceUrl: "https://www.comics.org/issue/1581806/", series: { yearBegan: 2016, gcdId: 103084 }, issueNumber: "1",
  }]);
  expect(calls[0]!.auth).toBeNull();
  expect(await lookupComicInGcd(parseBarcode("76194134192700121")!)).toMatchObject([{ variant: "Kenneth Rocafort Cover", note: null }]);
  const [unknown] = await lookupComicInGcd(parseBarcode("76194134192700132")!);
  expect(unknown).toMatchObject({ issueNumber: "1", variant: "Portada 3, impresión 2", imageUrl: null, note: expect.stringContaining("otra portada") });
});

it("usa la cuenta si está configurada y distingue un bloqueo de una clave equivocada", async () => {
  vi.stubEnv("GCD_USER", "a@b.mx");
  vi.stubEnv("GCD_PASSWORD", "ñu");
  respond = () => 403;
  await expect(searchGcdSeries("Batman")).rejects.toThrow("bloqueó");
  expect(calls[0]!.auth).toBe(`Basic ${Buffer.from("a@b.mx:ñu").toString("base64")}`);
  respond = () => 401;
  await expect(searchGcdSeries("Batman")).rejects.toThrow("clave");
});

it("la búsqueda de series omite los tomos recopilatorios", async () => {
  respond = () => page([series, { ...series, id: 2, publication_type: "book" }]);
  expect(await searchGcdSeries("Superman")).toEqual([{ metronId: null, gcdId: 103084, name: "Superman", yearBegan: 2016, volume: null, issueCount: 45, publisher: "DC" }]);
});

it("trae todos los números de la serie y no sigue enlaces ajenos", async () => {
  respond = (url) => url.searchParams.get("page") === "2"
    ? page([{ ...main, number: "[nn]", key_date: "" }])
    : page([{ ...main, number: "2" }], "https://www.comics.org/api/v2/issues/?page=2");
  expect(await fetchGcdSeriesIssues(103084)).toEqual([{ number: "2", coverDate: "2016-08-01" }, { number: "1", coverDate: null }]);
  respond = () => page([main], "https://evil.example/");
  await expect(fetchGcdSeriesIssues(103084)).rejects.toThrow("inesperado");
});

it("da el artista de la portada, y nunca el de otra variante", async () => {
  const stories = [{ type: { name: "comic story" }, pencils: ["Otro"] }, { type: { name: "cover" }, pencils: ["Stanley Lau (as Artgerm)", "?"] }];
  respond = (url) => (url.pathname === "/api/v2/issues/1581806/" ? { ...main, stories } : catalog(url));
  const item = { source_url: null, barcode: main.barcode, gcd_id: null, issue_number: "1", variant: "", grouping: null };
  expect(await fetchGcdDetails(item)).toEqual({ publisher: "DC", artists: ["Stanley Lau"], coverUrl: main.cover_url });
  expect(await fetchGcdDetails({ ...item, barcode: "76194134192700132", variant: "Portada 3" })).toEqual({ publisher: "DC", artists: [], coverUrl: null });
});
