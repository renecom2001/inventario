import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fillCovers } from "../src/lib/lookup/covers";
import { deletePhoto, readPhoto, saveCover, savePhoto } from "../src/lib/photos";
import { pool } from "../src/lib/db";
import * as repo from "../src/lib/repo";
import { parseNewItem } from "../src/lib/validate";

// Usa una base aparte: las pruebas la vacían.
const url = process.env.TEST_DATABASE_URL;

const comic = (number: string, extra: object = {}) =>
  parseNewItem({
    clientId: randomUUID(), type: "comic", series: { name: "Batman", yearBegan: 2016 }, issueNumber: number,
    copy: { condition: "Sin calificar" }, ...extra,
  });

describe.skipIf(!url)("repo", () => {
  beforeAll(() => {
    process.env.DATABASE_URL = url;
    execFileSync("node", ["scripts/migrate.mjs"], { env: { ...process.env, DATABASE_URL: url } });
    execFileSync("node", ["scripts/migrate.mjs"], { env: { ...process.env, DATABASE_URL: url } });
  });
  beforeEach(async () => {
    await pool().query("TRUNCATE series, series_issues, items, copies, pending_scans RESTART IDENTITY CASCADE");
  });
  afterAll(() => pool().end());

  it("un doble toque crea un solo ejemplar", async () => {
    const item = comic("1");
    const [a, b] = await Promise.all([repo.addItem(item), repo.addItem(item)]);
    expect(a.itemId).toBe(b.itemId);
    expect((await repo.getItem(a.itemId))!.copies).toHaveLength(1);
  });

  it("agrupa por serie, cuenta variantes una vez y calcula faltantes", async () => {
    const { seriesId } = await repo.addItem(comic("001"));
    await repo.addItem(comic("1", { variant: "Portada B" }));
    await repo.addItem(comic("3"));
    await repo.addItem(comic("1", { series: { name: "Batman", yearBegan: 1940 } }));
    expect((await repo.listSeries()).length).toBe(2);
    await repo.saveCatalog(seriesId!, ["1", "2", "3", "4"].map((number) => ({ number, coverDate: "2016-08-01" })));
    const found = (await repo.getSeries(seriesId!))!;
    expect(found.items).toHaveLength(3);
    expect(found.run).toMatchObject({ missing: ["2", "4"], ownedCount: 2, total: 4 });
  });

  it("al borrar el último ejemplar el número vuelve a faltar", async () => {
    const { seriesId, itemId } = await repo.addItem(comic("1"));
    await repo.addItem(comic("2"));
    const copy = (await repo.getItem(itemId))!.copies[0]!;
    expect(await repo.deleteCopy(copy.id)).toEqual({ itemId, itemDeleted: true });
    expect((await repo.getSeries(seriesId!))!.run.missing).toEqual(["1"]);
  });

  it("une la serie capturada a mano con la identificada después", async () => {
    const manual = await repo.addItem(comic("1"));
    const scanned = await repo.addItem(comic("2", { series: { name: "Batman", yearBegan: 2016, volume: 3, metronId: 77 } }));
    expect(scanned.seriesId).toBe(manual.seriesId);
  });

  it("una misma serie puede estar en los dos catálogos, y dos series homónimas no se mezclan", async () => {
    const named = (gcdId: number | null, metronId: number | null) => ({ series: { name: "Batman", yearBegan: 2016, gcdId, metronId } });
    const first = await repo.addItem(comic("1", named(103016, null)));
    expect((await repo.addItem(comic("2", named(null, 77)))).seriesId).toBe(first.seriesId);
    expect((await repo.addItem(comic("3", named(103016, null)))).seriesId).toBe(first.seriesId);
    expect((await repo.addItem(comic("1", named(104082, null)))).seriesId).not.toBe(first.seriesId);
    expect((await repo.getSeries(first.seriesId!))!.series).toMatchObject({ gcd_id: 103016, metron_id: 77 });
  });

  it("una portada descargada no cuenta como foto propia ni la reemplaza", async () => {
    const { itemId } = await repo.addItem(comic("1", { source: "gcd", imageUrl: "https://files1.comics.org/a.jpg?verify=1" }));
    expect((await repo.getItem(itemId))!.item.image_url).toBeNull();
    const cover = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1]);
    const mine = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 2]);
    await saveCover(itemId, cover);
    expect((await repo.getItem(itemId))!.item).toMatchObject({ own_photo: false, image_url: expect.stringContaining("/foto?v=") });
    await deletePhoto(itemId);
    expect(await readPhoto(itemId)).toEqual(cover);
    await savePhoto(itemId, mine);
    await saveCover(itemId, cover);
    expect((await repo.getItem(itemId))!.item.own_photo).toBe(true);
    expect(await readPhoto(itemId)).toEqual(mine);
  });

  it("no guarda el código de un cómic si falta el suplemento", async () => {
    const a = await repo.addItem(comic("1", { barcode: "759606095582" }));
    const b = await repo.addItem(comic("2", { barcode: "759606095582" }));
    expect(a.itemId).not.toBe(b.itemId);
    expect(await repo.findOwned("759606095582")).toEqual([]);
  });

  it("guarda CGC y rechaza un certificado repetido", async () => {
    const graded = { condition: "Calificado", grade: "9.8", certNumber: "4012345001" };
    const { itemId } = await repo.addItem(comic("1", { copy: graded }));
    expect((await repo.getItem(itemId))!.copies[0]).toMatchObject({ grader: "CGC", grade: 9.8, cert_number: "4012345001" });
    await expect(repo.addItem(comic("2", { copy: graded }))).rejects.toThrow("certificado");
    expect((await repo.listSeries())[0]!.run.ownedCount).toBe(1);
  });

  it("dos códigos del mismo número piden nombre de variante", async () => {
    await repo.addItem(comic("1", { barcode: "75960609558200111" }));
    await expect(repo.addItem(comic("1", { barcode: "75960609558200121" }))).rejects.toThrow("variante");
    await repo.addItem(comic("1", { barcode: "75960609558200121", variant: "Portada 2" }));
    expect(await repo.findOwned("75960609558200121")).toHaveLength(1);
  });

  it("busca sin tratar % como comodín", async () => {
    await repo.addItem(parseNewItem({ clientId: randomUUID(), type: "videogame", title: "Zelda 100%", grouping: "Nintendo 64", copy: { condition: "Suelto" } }));
    await repo.addItem(comic("1"));
    expect(await repo.listItems({ query: "%" })).toHaveLength(1);
    expect(await repo.listItems({ query: "nintendo" })).toHaveLength(1);
    await pool().query("UPDATE items SET genres = '{Acción}' WHERE type = 'videogame'");
    await pool().query("UPDATE items SET grouping = 'DC', artists = '{Artgerm}' WHERE type = 'comic'");
    expect(await repo.listItems({ query: "ZELDA accion" })).toHaveLength(1);
    expect(await repo.listItems({ query: "dc artgerm batman" })).toHaveLength(1);
    expect(await repo.listItems({ query: "dc artgerm zelda" })).toHaveLength(0);
  });

  it("la foto propia sustituye a la portada, y se borra con el artículo", async () => {
    const { itemId } = await repo.addItem(comic("1", { imageUrl: "https://static.metron.cloud/a.jpg" }));
    expect((await repo.getItem(itemId))!.item).toMatchObject({ own_photo: false, image_url: "https://static.metron.cloud/a.jpg" });
    await expect(savePhoto(itemId, Buffer.from("<svg onload=x>"))).rejects.toThrow("no es una foto");
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1]);
    await savePhoto(itemId, jpeg);
    expect((await repo.listItems({}))[0]).toMatchObject({ own_photo: true, copies: 1, image_url: expect.stringContaining(`/api/articulos/${itemId}/foto?v=`) });
    expect(await readPhoto(itemId)).toEqual(jpeg);
    await repo.deleteCopy((await repo.getItem(itemId))!.copies[0]!.id);
    expect(await readPhoto(itemId)).toBeNull();
  });

  it("vuelve a buscar portadas solo al pasar el plazo o al agregar una fuente", async () => {
    for (const key of ["TWITCH_CLIENT_ID", "TWITCH_CLIENT_SECRET", "RETAILERAPI_KEY", "METRON_TOKEN"]) vi.stubEnv(key, "");
    const search = vi.fn(async (url: string) => Response.json(url.includes("id.twitch.tv") ? { access_token: "t" } : [{ name: "Halo 3", cover: { image_id: "co1" }, platforms: [{ name: "Xbox 360" }] }]));
    vi.stubGlobal("fetch", search);
    const { itemId } = await repo.addItem(parseNewItem({ clientId: randomUUID(), type: "videogame", title: "Halo 3", grouping: "Xbox 360", copy: { condition: "Completo" } }));
    await fillCovers();
    await fillCovers();
    expect(search).not.toHaveBeenCalled();
    vi.stubEnv("TWITCH_CLIENT_ID", "x");
    vi.stubEnv("TWITCH_CLIENT_SECRET", "x");
    await fillCovers();
    expect((await repo.getItem(itemId))!.item.image_url).toContain("co1.jpg");
    search.mockClear();
    await fillCovers();
    expect(search).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
});
