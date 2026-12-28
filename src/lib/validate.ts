import { parseBarcode } from "./barcode";
import { normalizeIssue } from "./issues";
import { isItemType, type ItemType } from "./types";

export class InputError extends Error {}

type Raw = Record<string, unknown>;

export function asObject(value: unknown): Raw {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new InputError("Datos no válidos.");
  return value as Raw;
}

function text(raw: Raw, key: string, max = 300): string | null {
  const value = raw[key];
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new InputError("Datos no válidos.");
  return value.trim().slice(0, max) || null;
}

function number(raw: Raw, key: string, min: number, max: number, label: string): number | null {
  const value = raw[key];
  if (value === undefined || value === null || value === "") return null;
  const parsed = typeof value === "string" ? Number(value.replace(",", ".")) : value;
  if (typeof parsed !== "number" || !Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new InputError(`${label}: escribe un valor entre ${min} y ${max}.`);
  }
  return parsed;
}

function integer(raw: Raw, key: string, min: number, max: number, label: string): number | null {
  const value = number(raw, key, min, max, label);
  if (value !== null && !Number.isInteger(value)) throw new InputError(`${label}: escribe un número entero.`);
  return value;
}

/** Solo https: estas direcciones terminan en enlaces e imágenes. */
function httpsUrl(raw: Raw, key: string): string | null {
  const value = text(raw, key, 1000);
  if (!value) return null;
  try {
    return new URL(value).protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

export interface CopyInput {
  condition: string;
  grader: string | null;
  grade: number | null;
  certNumber: string | null;
  labelType: string | null;
  paidAmount: number | null;
  paidCurrency: "MXN" | "USD" | null;
  notes: string | null;
}

export interface NewItem {
  clientId: string;
  type: ItemType;
  title: string;
  grouping: string | null;
  year: number | null;
  barcode: string | null;
  imageUrl: string | null;
  source: string;
  sourceUrl: string | null;
  variant: string;
  series: { name: string; yearBegan: number | null; volume: number | null; metronId: number | null; gcdId: number | null } | null;
  issueNumber: string | null;
  copy: CopyInput;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseClientId(value: unknown): string {
  if (typeof value !== "string" || !UUID.test(value)) throw new InputError("Datos no válidos.");
  return value;
}

export function parseCopy(value: unknown): CopyInput {
  const raw = asObject(value);
  const condition = text(raw, "condition", 60);
  if (!condition) throw new InputError("Elige el estado del artículo.");
  const graded = condition === "Calificado";
  const paidAmount = number(raw, "paidAmount", 0, 99_999_999, "Precio pagado");
  const copy: CopyInput = {
    condition,
    grader: graded ? (text(raw, "grader", 20) ?? "CGC") : null,
    grade: graded ? number(raw, "grade", 0.5, 10, "Calificación") : null,
    certNumber: graded ? (text(raw, "certNumber", 40)?.replace(/\s/g, "") ?? null) : null,
    labelType: graded ? text(raw, "labelType", 40) : null,
    paidAmount,
    paidCurrency: paidAmount === null ? null : raw.paidCurrency === "USD" ? "USD" : "MXN",
    notes: text(raw, "notes", 2000),
  };
  if (graded && copy.grade === null) throw new InputError("Escribe la calificación, por ejemplo 9.8.");
  return copy;
}

export function parseNewItem(value: unknown): NewItem {
  const raw = asObject(value);
  if (!isItemType(raw.type)) throw new InputError("Elige el tipo de artículo.");
  const type = raw.type;

  const parsedCode = parseBarcode(text(raw, "barcode", 40) ?? "");
  // Sin el suplemento de 5 dígitos, el código de un cómic es el mismo para toda la serie.
  const barcode = parsedCode && (type !== "comic" || parsedCode.addon.length === 5) ? parsedCode.code : null;

  let series: NewItem["series"] = null;
  let issueNumber: string | null = null;
  let title = text(raw, "title");
  if (type === "comic") {
    const rawSeries = asObject(raw.series);
    const name = text(rawSeries, "name");
    issueNumber = normalizeIssue(text(raw, "issueNumber", 25) ?? "");
    if (!name) throw new InputError("Escribe el nombre de la serie.");
    if (!issueNumber) throw new InputError("Escribe el número del cómic.");
    series = {
      name,
      yearBegan: integer(rawSeries, "yearBegan", 1890, 2100, "Año de inicio"),
      volume: integer(rawSeries, "volume", 1, 999, "Volumen"),
      metronId: integer(rawSeries, "metronId", 1, 2_147_483_647, "Serie"),
      gcdId: integer(rawSeries, "gcdId", 1, 2_147_483_647, "Serie"),
    };
    title = `${name} #${issueNumber}`;
  }
  if (!title) throw new InputError("Escribe el nombre del artículo.");

  const source = text(raw, "source", 20) ?? "manual";
  return {
    clientId: parseClientId(raw.clientId),
    type,
    title,
    grouping: text(raw, "grouping", 120),
    year: integer(raw, "year", 1800, 2100, "Año"),
    barcode,
    // Las condiciones de Discogs no permiten guardar sus imágenes. Las direcciones de Grand Comics Database vencen: esa portada se descarga después.
    imageUrl: source === "discogs" || source === "gcd" ? null : httpsUrl(raw, "imageUrl"),
    source,
    sourceUrl: httpsUrl(raw, "sourceUrl"),
    variant: text(raw, "variant", 120) ?? "",
    series,
    issueNumber,
    copy: parseCopy(raw.copy),
  };
}

export function parseGoal(value: unknown): { from: number | null; to: number | null } {
  const raw = asObject(value);
  const from = integer(raw, "from", 0, 5000, "Desde");
  const to = integer(raw, "to", 0, 5000, "Hasta");
  if (from !== null && to === null) throw new InputError("Escribe hasta qué número quieres llegar.");
  if (from !== null && to !== null && from > to) throw new InputError("El inicio debe ser menor que el final.");
  return { from, to };
}
