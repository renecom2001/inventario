import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fetchComicDetails } from "../src/lib/lookup/metron";
import { fetchWork } from "../src/lib/lookup/wikidata";

let respond: (url: URL) => unknown;
beforeEach(() => {
  process.env.METRON_TOKEN = "m";
  vi.stubGlobal("fetch", async (url: string) => {
    const body = respond(new URL(url));
    return body === null ? new Response("", { status: 404 }) : Response.json(body);
  });
});
afterEach(() => vi.unstubAllGlobals());

const page = (results: unknown[]) => ({ results, next: null });
const role = (creator: string, ...names: string[]) => ({ creator, role: names.map((name) => ({ name })) });
const detail = {
  publisher: { name: "DC Comics" },
  credits: [role("Tom King", "Writer"), role("David Finch", "Penciller", "Cover")],
  variants: [
    { name: "Cover B Artgerm Cardstock Variant (1:25)", upc: "76194134192700121", image: "https://static.metron.cloud/b.jpg" },
    { name: "Pride Foil Variant", upc: "76194134192700131" },
  ],
};
const comic = { source_url: "https://metron.cloud/issue/9/", metron_id: 5, issue_number: "1", barcode: "76194134192700111", variant: "" };

it("cómics: editorial y artista de la portada principal", async () => {
  respond = (url) => (url.pathname === "/api/issue/9/" ? detail : null);
  expect(await fetchComicDetails(comic)).toEqual({ publisher: "DC Comics", artists: ["David Finch"], variantImage: null });
});

it("cómics: el artista de una variante sale de su nombre y debe existir en Metron", async () => {
  const known = [{ name: 'Stanley "Artgerm" Lau' }, { name: "Artie Germ" }];
  respond = (url) => (url.pathname === "/api/issue/9/" ? detail : url.pathname === "/api/creator/" ? page(url.searchParams.get("name") === "artgerm" ? known : []) : null);
  const variant = { ...comic, variant: "Portada 2, impresión 1" };
  expect(await fetchComicDetails({ ...variant, barcode: "76194134192700121" })).toEqual({ publisher: "DC Comics", artists: ['Stanley "Artgerm" Lau'], variantImage: "https://static.metron.cloud/b.jpg" });
  // "Pride" no es una persona: no se inventa un artista ni se usa el de la portada principal.
  expect(await fetchComicDetails({ ...variant, barcode: "76194134192700131" })).toMatchObject({ artists: [] });
  expect(await fetchComicDetails({ ...variant, barcode: "76194134192700141" })).toMatchObject({ artists: [], variantImage: null });
});

const claim = (id: string) => ({ mainsnak: { datavalue: { value: { id } } } });
const entity = (id: string, name: string, extra = {}) => ({ id, labels: { en: { value: name } }, ...extra });
const WORKS: Record<string, unknown> = {
  Q1: entity("Q1", "Resident Evil 4", { claims: { P400: [claim("P2")], P136: [claim("G1")] }, sitelinks: { eswiki: { title: "Resident Evil 4" } } }),
  Q2: entity("Q2", "Resident Evil 4", { claims: { P400: [claim("P5")], P136: [claim("G1")] }, sitelinks: { eswiki: { title: "Resident Evil 4 (2023)" } } }),
  P2: entity("P2", "PlayStation 2"), P5: entity("P5", "PlayStation 5"), G1: entity("G1", "survival horror"),
};
const plot = "Leon S. Kennedy viaja a un pueblo de España para rescatar a la hija del presidente de los Estados Unidos.";

it("juegos: distingue por consola y prefiere el argumento de Wikipedia en español", async () => {
  respond = (url) => {
    if (url.hostname === "es.wikipedia.org") return { query: { pages: [{ extract: url.searchParams.get("titles")!.includes("2023") ? `Resident Evil 4 es un videojuego de terror desarrollado por Capcom.\n\n\n== Argumento ==\n${plot}\n\n== Desarrollo ==\nOtra cosa.` : "Otro juego distinto que no corresponde a esta consola." }] } };
    if (url.searchParams.get("action") === "query") return { query: { search: [{ title: "Q1" }, { title: "Q2" }] } };
    return { entities: Object.fromEntries(url.searchParams.get("ids")!.split("|").map((id) => [id, WORKS[id]])) };
  };
  const game = { type: "videogame" as const, title: "Resident Evil 4", grouping: "PlayStation 5", source_url: null };
  expect(await fetchWork(game)).toEqual({ genres: ["survival horror"], synopsis: { text: plot, lang: "es", url: "https://es.wikipedia.org/wiki/Resident_Evil_4_(2023)" } });
  // Ninguno salió en esa consola: mejor sin datos que con los de otro.
  expect(await fetchWork({ ...game, grouping: "Nintendo 64" })).toBeNull();
  expect(await fetchWork({ ...game, title: "Resident Evil" })).toBeNull();
});
