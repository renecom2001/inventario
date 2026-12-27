import { describe, expect, it } from "vitest";
import { comicAddon, parseBarcode } from "../src/lib/barcode";
import { buildRun, compareIssues, normalizeIssue } from "../src/lib/issues";
import { closeUpLens, rearLenses, visibleArea } from "../src/lib/camera";
import { ScanGate } from "../src/lib/scan-gate";

const COMIC = "75960609558200111";

describe("parseBarcode", () => {
  it("separa el suplemento de un cómic", () => {
    const parsed = parseBarcode(COMIC);
    expect(parsed).toEqual({ code: COMIC, main: "759606095582", addon: "00111" });
    expect(comicAddon(parsed!)).toEqual({ issue: "1", cover: "1", printing: "1" });
  });
  it("quita el cero que agrega el lector a los UPC", () => {
    expect(parseBarcode("0759606095582")?.code).toBe("759606095582");
    expect(parseBarcode("0759606095582 00111")?.code).toBe(COMIC);
  });
  it("acepta EAN-13 y EAN-8", () => {
    expect(parseBarcode("5702016617245")?.main).toBe("5702016617245");
    expect(parseBarcode("96385074")?.main).toBe("96385074");
  });
  it("rechaza dígitos equivocados, texto y vacío", () => {
    expect(parseBarcode("759606095583")).toBeNull();
    expect(parseBarcode("https://example.com/123456789012")).toBeNull();
    expect(parseBarcode("")).toBeNull();
  });
});

describe("numeración", () => {
  it("normaliza", () => {
    expect(normalizeIssue(" #001 ")).toBe("1");
    expect(normalizeIssue("0")).toBe("0");
    expect(normalizeIssue("1.mu")).toBe("1.MU");
  });
  it("ordena enteros, fracciones y especiales", () => {
    expect(["10", "2", "1.MU", "½", "1", "ANNUAL"].sort(compareIssues)).toEqual(["½", "1", "1.MU", "2", "10", "ANNUAL"]);
  });
});

describe("buildRun", () => {
  const none = { goalFrom: null, goalTo: null };
  it("usa el catálogo e incluye faltantes posteriores al último que se tiene", () => {
    const run = buildRun({ catalog: ["1", "2", "3", "4"], owned: ["2"], ...none });
    expect(run).toMatchObject({ missing: ["1", "3", "4"], ownedCount: 1, total: 4, basis: "catalog" });
  });
  it("recorta el catálogo al rango", () => {
    expect(buildRun({ catalog: ["1", "2", "3", "4"], owned: ["2"], goalFrom: 2, goalTo: 3 }).missing).toEqual(["3"]);
  });
  it("sin catálogo usa el rango o los huecos", () => {
    expect(buildRun({ catalog: [], owned: ["2"], goalFrom: 1, goalTo: 4 }).missing).toEqual(["1", "3", "4"]);
    expect(buildRun({ catalog: [], owned: ["2", "5"], ...none })).toMatchObject({ missing: ["1", "3", "4"], basis: "gaps" });
  });
  it("muestra un número fuera del catálogo sin inflar el total", () => {
    const run = buildRun({ catalog: ["1"], owned: ["1", "½"], ...none });
    expect(run).toMatchObject({ ownedCount: 1, total: 1, missing: [] });
    expect(run.cells).toHaveLength(2);
  });
});

describe("ScanGate", () => {
  it("espera el suplemento antes de aceptar el código corto", () => {
    const gate = new ScanGate();
    expect(gate.push("759606095582", 0)).toBeNull();
    expect(gate.push("759606095582", 200)).toBeNull();
    expect(gate.push(COMIC, 400)).toBeNull();
    expect(gate.push(COMIC, 600)).toBe(COMIC);
  });
  it("acepta un código sin suplemento tras la espera", () => {
    const gate = new ScanGate();
    gate.push("759606095582", 0);
    expect(gate.push("759606095582", 1300)).toBe("759606095582");
  });
  it("no espera un suplemento que no puede existir", () => {
    const gate = new ScanGate();
    gate.push("0711719577966", 0, false);
    expect(gate.push("0711719577966", 100, false)).toBe("711719577966");
    gate.push("5702016617245", 200);
    expect(gate.push("5702016617245", 300)).toBe("5702016617245");
  });
  it("distingue dos números seguidos de la misma serie", () => {
    const gate = new ScanGate();
    gate.push(COMIC, 0);
    gate.push(COMIC, 200);
    expect(gate.push("75960609558200211", 900)).toBeNull();
    expect(gate.push("75960609558200211", 1100)).toBe("75960609558200211");
  });
  it("no repite el código mientras siga en cuadro, y lo admite después", () => {
    const gate = new ScanGate();
    gate.push(COMIC, 0);
    expect(gate.push(COMIC, 200)).toBe(COMIC);
    expect(gate.push(COMIC, 2000)).toBeNull();
    expect(gate.push(COMIC, 4000)).toBeNull();
    expect(gate.push(COMIC, 8000)).toBeNull();
    expect(gate.push(COMIC, 8200)).toBe(COMIC);
  });
});

describe("cámara", () => {
  const lens = (label: string) => ({ deviceId: label, label });
  it("elige la que enfoca de cerca, en inglés o español", () => {
    const pro = ["Front Camera", "Back Camera", "Back Dual Wide Camera", "Back Triple Camera", "Back Ultra Wide Camera"].map(lens);
    expect(closeUpLens(pro)?.label).toBe("Back Triple Camera");
    expect(closeUpLens(["Cámara frontal", "Cámara trasera", "Cámara trasera doble con gran angular"].map(lens))?.label).toBe("Cámara trasera doble con gran angular");
    expect(rearLenses(pro)).toHaveLength(4);
  });
  it("no cambia si no hay una mejor, y descarta la doble con telefoto", () => {
    expect(closeUpLens(["Back Camera", "Back Dual Camera"].map(lens))).toBeNull();
    expect(closeUpLens([lens("")])).toBeNull();
  });
  it("calcula la parte visible del video", () => {
    expect(visibleArea({ width: 2160, height: 3840 }, { width: 360, height: 270 })).toEqual({ x: 0, y: 1110, width: 2160, height: 1620 });
    expect(visibleArea({ width: 1920, height: 1080 }, { width: 300, height: 300 })).toEqual({ x: 420, y: 0, width: 1080, height: 1080 });
  });
});
