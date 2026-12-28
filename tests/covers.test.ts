import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { gameCover, storeCover, vinylCover } from "../src/lib/lookup/covers";
import { plain } from "../src/lib/lookup/names";

let calls: string[];
let respond: (url: string, body: string) => unknown;
beforeEach(() => {
  calls = [];
  process.env.TWITCH_CLIENT_ID = "id";
  process.env.TWITCH_CLIENT_SECRET = "secret";
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push(url);
    if (url.startsWith("https://id.twitch.tv/")) return Response.json({ access_token: "t", expires_in: 5000 });
    const body = respond(url, String(init.body ?? ""));
    return body === null ? new Response("", { status: 404 }) : Response.json(body);
  });
});
afterEach(() => vi.unstubAllGlobals());

const game = (name: string, image_id: string, ...platforms: string[]) => ({ name, cover: { image_id }, platforms: platforms.map((p) => ({ name: p })) });

it("compara nombres sin signos, acentos ni edición", () => {
  expect(plain("Pokémon™: Let’s Go")).toBe(plain("Pokemon Let's Go"));
  expect(plain("God of War Ragnarök - Launch Edition")).toBe(plain("God of War Ragnarok"));
  expect(plain("Halo 3")).not.toBe(plain("Halo 3: ODST"));
});

it("IGDB: exige el mismo nombre y la misma consola", async () => {
  respond = () => [game("Resident Evil 4 VR", "vr", "PlayStation 5"), game("Resident Evil 4", "old", "PlayStation 2", "Nintendo GameCube"), game("Resident Evil 4", "new", "PlayStation 5", "Xbox Series X|S")];
  expect(await gameCover({ title: "Resident Evil 4", grouping: "PlayStation 5" })).toBe("https://images.igdb.com/igdb/image/upload/t_720p/new.jpg");
  expect(await gameCover({ title: "Resident Evil 4", grouping: "GameCube" })).toContain("/old.jpg");
  expect(await gameCover({ title: "Resident Evil 4", grouping: "Nintendo 64" })).toBeNull();
  expect(await gameCover({ title: "Resident Evil", grouping: "PlayStation 5" })).toBeNull();
});

it("vinilos: usa el código y solo acepta una portada que existe", async () => {
  respond = (url) => url.includes("musicbrainz") ? { releases: [{ title: "Discovery", "release-group": { id: "g1" } }] } : { images: [{ front: true }] };
  const album = { title: "Discovery", grouping: "Daft Punk", barcode: "724384960612" };
  expect(await vinylCover(album)).toBe("https://coverartarchive.org/release-group/g1/front-500");
  expect(decodeURIComponent(calls[0]!)).toContain("barcode:724384960612");
  respond = (url) => url.includes("musicbrainz") ? { releases: [{ title: "Discovery", "release-group": { id: "g1" } }] } : null;
  expect(await vinylCover(album)).toBeNull();
});

it("tiendas: no usa la imagen de un código sin confirmar", async () => {
  process.env.RETAILERAPI_KEY = "r";
  const product = { title: "LEGO Rivendell", brand: "LEGO", image_url: "https://i5.walmartimages.com/a.jpg" };
  const item = { type: "lego" as const, barcode: "673419376945" };
  respond = () => ({ ...product, upc: item.barcode });
  expect(await storeCover(item)).toBe(product.image_url);
  respond = () => product;
  expect(await storeCover(item)).toBeNull();
  delete process.env.RETAILERAPI_KEY;
});
