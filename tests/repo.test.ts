import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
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

  it("busca sin tratar % como comodín y cuenta por tipo", async () => {
    await repo.addItem(parseNewItem({ clientId: randomUUID(), type: "videogame", title: "Zelda 100%", grouping: "Nintendo 64", copy: { condition: "Suelto" } }));
    await repo.addItem(comic("1"));
    expect(await repo.listItems({ query: "%" })).toHaveLength(1);
    expect(await repo.listItems({ query: "nintendo" })).toHaveLength(1);
    expect(await repo.countsByType()).toEqual({ videogame: 1, comic: 1 });
  });
});
