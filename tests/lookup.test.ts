import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { parseBarcode } from "../src/lib/barcode";
import { fetchSeriesIssues, lookupComic } from "../src/lib/lookup/metron";
import { gameTitle, guessConsole } from "../src/lib/consoles";
import { guessType, lookupProduct, lookupVinyl } from "../src/lib/lookup/products";

const calls: { url: string; auth: string | null }[] = [];
let respond: (url: string) => { status?: number; body: unknown };

beforeEach(() => {
  calls.length = 0;
  process.env.METRON_TOKEN = "m";
  process.env.DISCOGS_TOKEN = "d";
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push({ url, auth: new Headers(init.headers).get("authorization") });
    const { status = 200, body } = respond(url);
    return new Response(JSON.stringify(body), { status });
  });
});
afterEach(() => vi.unstubAllGlobals());

const issue = { id: 9, number: "1", cover_date: "2018-01-01", image: "https://static.metron.cloud/a.jpg", issue: "X (2018) #1", series: { id: 5, name: "X", volume: 1, year_began: 2018 } };

it("Metron: código exacto", async () => {
  respond = () => ({ body: { results: [issue], next: null } });
  const [found] = await lookupComic(parseBarcode("75960609558200111")!);
  expect(found).toMatchObject({ issueNumber: "1", series: { metronId: 5, yearBegan: 2018 }, variant: "", note: null });
  expect(calls).toEqual([{ url: "https://metron.cloud/api/issue/?upc=75960609558200111", auth: "Bearer m" }]);
});

it("Metron: una variante desconocida se propone sin la imagen equivocada", async () => {
  respond = (url) => ({ body: { results: url.endsWith("00111") ? [issue] : [], next: null } });
  const [found] = await lookupComic(parseBarcode("75960609558200132")!);
  expect(found).toMatchObject({ barcode: "75960609558200132", variant: "Portada 3, impresión 2", imageUrl: null });
});

it("Metron: recorre las páginas y no sigue enlaces ajenos", async () => {
  respond = (url) => ({ body: { results: [{ ...issue, number: url.includes("page=2") ? "2" : "1" }], next: url.includes("page=2") ? null : "https://metron.cloud/api/series/5/issue_list/?page=2" } });
  expect((await fetchSeriesIssues(5)).map((i) => i.number)).toEqual(["1", "2"]);
  respond = () => ({ body: { results: [issue], next: "https://evil.example/" } });
  await expect(fetchSeriesIssues(5)).rejects.toThrow("inesperado");
});

it("distingue límite, clave rechazada y clave ausente", async () => {
  const code = parseBarcode("75960609558200111")!;
  respond = () => ({ status: 429, body: {} });
  await expect(lookupComic(code)).rejects.toThrow("límite");
  respond = () => ({ status: 401, body: {} });
  await expect(lookupComic(code)).rejects.toThrow("clave");
  delete process.env.METRON_TOKEN;
  await expect(lookupComic(code)).rejects.toThrow("configurada");
});

it("Discogs: separa artista y álbum, y omite lo que no es vinilo", async () => {
  respond = () => ({ body: { results: [
    { id: 1, title: "Daft Punk - Discovery", year: "2001", format: ["Vinyl", "LP"], catno: "V2940" },
    { id: 2, title: "Daft Punk - Discovery", year: "2001", format: ["CD"] },
  ] } });
  const found = await lookupVinyl(parseBarcode("724384960612")!);
  expect(found).toHaveLength(1);
  expect(found[0]).toMatchObject({ grouping: "Daft Punk", title: "Discovery", year: 2001, variant: "V2940", imageUrl: null });
});

it("UPCitemdb: propone el tipo y descarta imágenes sin https", async () => {
  respond = () => ({ body: { items: [{ title: "LEGO Star Wars X-Wing", brand: "LEGO", category: "Toys", images: ["http://a/b.jpg"] }] } });
  expect((await lookupProduct(parseBarcode("5702016617245")!, null))[0]).toMatchObject({ type: "lego", imageUrl: null });
  expect(guessType("Dune [Blu-ray]", "Media > DVDs & Videos")).toBe("bluray");
  expect(guessType("Funko POP Vinyl Figure Batman", "Toys")).toBe("collectible");
  expect(guessType("Mario Kart", "Software > Video Game Software")).toBe("videogame");
  expect(guessConsole("Halo 3 - Xbox 360")).toBe("Xbox 360");
  expect(guessConsole("God of War PS2 Greatest Hits")).toBe("PlayStation 2");
  expect(guessConsole("Zelda Wii U")).toBe("Wii U");
  expect(guessType("Agua mineral", "Food")).toBeNull();
});

it("quita la consola del final sin dañar los nombres que la llevan", () => {
  const cases: Record<string, string> = {
    "EA SPORTS FC 27 - PlayStation 5": "EA SPORTS FC 27", "Crash Bandicoot (PS1)": "Crash Bandicoot", "Super Mario 64 Nintendo 64": "Super Mario 64",
    "Halo Infinite - Xbox Series X|S, Xbox One": "Halo Infinite", "Zelda: Ocarina of Time for N64": "Zelda: Ocarina of Time",
    "Mario Kart Wii": "Mario Kart Wii", "Mario Kart DS": "Mario Kart DS", "Nintendo Switch Sports": "Nintendo Switch Sports", "Wii Sports": "Wii Sports", "PlayStation 5": "PlayStation 5",
  };
  for (const [raw, clean] of Object.entries(cases)) expect(gameTitle(raw)).toBe(clean);
});
