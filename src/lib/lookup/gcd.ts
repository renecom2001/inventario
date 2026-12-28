import type { Barcode } from "../barcode";
import { normalizeIssue } from "../issues";
import type { Candidate, SeriesOption } from "../types";
import { getImage, getJson, SourceUnavailable } from "./http";

/**
 * Grand Comics Database, datos CC BY-SA 4.0. Funciona sin cuenta con 30 consultas por hora;
 * con una cuenta gratuita permite unas 2,000 al día.
 */
export const GCD = "Grand Comics Database";
const BASE = "https://www.comics.org/api/v2";
const MAX_PAGES = 15;

interface Page<T> { results: T[]; next: string | null }
interface GcdIssue {
  id: number;
  series: { id: number; name: string };
  number: string;
  variant_name: string;
  variant_of: number | null;
  key_date: string;
  barcode: string;
  cover_url: string;
}
interface GcdDetail extends GcdIssue { stories?: { type: { name: string }; pencils: string[] }[] }
interface GcdSeries { id: number; name: string; year_began: number | null; publisher: { name: string } | null; publication_type: string | null; issue_count: number }

async function get<T>(url: string): Promise<T | null> {
  const { GCD_USER: user, GCD_PASSWORD: password } = process.env;
  const headers: Record<string, string> = user && password ? { Authorization: `Basic ${Buffer.from(`${user}:${password}`).toString("base64")}` } : {};
  return (await getJson(url, headers, (status) => {
    // Sin permiso para leer no es lo mismo que una clave equivocada, que responde 401.
    if (status === 403) throw new SourceUnavailable("bloqueó la conexión");
  })) as T | null;
}

const list = async <T>(path: string, query: Record<string, string>): Promise<T[]> =>
  (await get<Page<T>>(`${BASE}/${path}/?${new URLSearchParams({ ...query, format: "json" })}`))?.results ?? [];

/** Los especiales sin número aparecen como "[nn]": para la colección son el número 1. */
const issueNumber = (number: string) => (/^\[?nn\]?$/i.test(number.trim()) ? "1" : normalizeIssue(number));

const seriesCache = new Map<number, GcdSeries>();
async function seriesInfo(id: number): Promise<GcdSeries | null> {
  const known = seriesCache.get(id);
  if (known) return known;
  const found = await get<GcdSeries>(`${BASE}/series/${id}/?format=json`);
  if (found) seriesCache.set(id, found);
  return found;
}

const mainCover = (code: string) => `${code.slice(0, 15)}11`;

export async function lookupComicInGcd(barcode: Barcode): Promise<Candidate[]> {
  let issues = await list<GcdIssue>("issues", { barcode: barcode.code });
  // Los dos últimos dígitos son portada e impresión: se busca la portada principal del mismo número.
  const exact = issues.length > 0;
  if (!exact && mainCover(barcode.code) !== barcode.code) issues = await list<GcdIssue>("issues", { barcode: mainCover(barcode.code) });

  const candidates: Candidate[] = [];
  for (const issue of issues.slice(0, 5)) {
    const series = await seriesInfo(issue.series.id);
    const number = issueNumber(issue.number);
    const cover = `Portada ${barcode.addon.charAt(3)}, impresión ${barcode.addon.charAt(4)}`;
    candidates.push({
      type: "comic",
      title: `${issue.series.name} #${number}`,
      grouping: series?.publisher?.name ?? null,
      year: Number(issue.key_date.slice(0, 4)) || null,
      barcode: barcode.code,
      // La imagen disponible sería de la portada principal, no de esta.
      imageUrl: exact && issue.cover_url.startsWith("https://") ? issue.cover_url : null,
      source: "gcd",
      sourceUrl: `https://www.comics.org/issue/${issue.id}/`,
      variant: !exact ? cover : issue.variant_of ? issue.variant_name || cover : "",
      note: exact ? null : `Es otra portada o reimpresión (código ${barcode.addon.slice(3)}). Escribe cuál es en "Variante".`,
      series: { name: issue.series.name, yearBegan: series?.year_began ?? null, volume: null, metronId: null, gcdId: issue.series.id },
      issueNumber: number,
    });
  }
  return candidates;
}

export async function searchGcdSeries(name: string): Promise<SeriesOption[]> {
  const found = await list<GcdSeries>("series", { search: name, language: "en" });
  // Los tomos recopilatorios se llaman igual que la serie, pero no son la tirada.
  return found.filter((series) => series.publication_type !== "book").slice(0, 20).map((series) => ({
    metronId: null, gcdId: series.id, name: series.name, yearBegan: series.year_began, volume: null,
    issueCount: series.issue_count, publisher: series.publisher?.name ?? null,
  }));
}

export async function fetchGcdSeriesIssues(gcdId: number): Promise<{ number: string; coverDate: string | null }[]> {
  const issues: { number: string; coverDate: string | null }[] = [];
  let url: string | null = `${BASE}/issues/?series=${gcdId}&variant_of=false&page_size=200&format=json`;
  for (let page = 0; url; page++) {
    // Una lista a medias marcaría como completas tiradas que no lo están.
    if (page === MAX_PAGES) throw new SourceUnavailable("tiene demasiados números en esta serie para traerlos de una vez");
    const current: Page<GcdIssue> | null = await get<Page<GcdIssue>>(url);
    for (const { number, key_date } of current?.results ?? []) {
      const [, year, month] = /^(\d{4})-(\d{2})/.exec(key_date) ?? [];
      issues.push({ number: issueNumber(number), coverDate: year && year !== "0000" ? `${year}-${month === "00" ? "01" : month}-01` : null });
    }
    // La cuenta viaja en cada petición: solo se siguen enlaces de la propia fuente.
    if (current?.next && !current.next.startsWith(`${BASE}/`)) throw new SourceUnavailable("envió un enlace inesperado");
    url = current?.next ?? null;
  }
  return issues;
}

export interface GcdWanted {
  source_url: string | null;
  barcode: string | null;
  gcd_id: number | null;
  issue_number: string | null;
  variant: string;
  grouping: string | null;
}

async function findIssueId(item: GcdWanted): Promise<number | null> {
  const known = /^https:\/\/www\.comics\.org\/issue\/(\d+)\/$/.exec(item.source_url ?? "");
  if (known) return Number(known[1]);
  if (item.barcode?.length === 17) {
    for (const barcode of new Set([item.barcode, mainCover(item.barcode)])) {
      const [found] = await list<GcdIssue>("issues", { barcode });
      if (found) return found.id;
    }
  }
  if (!item.gcd_id || !item.issue_number) return null;
  const [found] = await list<GcdIssue>("issues", { series: String(item.gcd_id), number: item.issue_number, variant_of: "false" });
  return found?.id ?? null;
}

/** Editorial, artista y portada. De una variante sin identificar solo se da la editorial: lo demás sería de otra portada. */
export async function fetchGcdDetails(item: GcdWanted): Promise<{ publisher: string | null; artists: string[]; coverUrl: string | null } | null> {
  const id = await findIssueId(item);
  const issue = id === null ? null : await get<GcdDetail>(`${BASE}/issues/${id}/?format=json`);
  if (!issue) return null;
  const publisher = item.grouping ? null : (await seriesInfo(issue.series.id))?.publisher?.name ?? null;
  if (item.variant && issue.barcode !== item.barcode) return { publisher, artists: [], coverUrl: null };
  const cover = issue.stories?.find(({ type }) => type.name === "cover");
  // Los créditos dudosos vienen como "?" y las firmas entre paréntesis: "Stanley Lau (as Artgerm)".
  const artists = (cover?.pencils ?? []).map((name) => name.replace(/\s*[([].*$/, "").trim()).filter((name) => /\p{L}/u.test(name));
  return { publisher, artists: [...new Set(artists)].slice(0, 3), coverUrl: issue.cover_url || null };
}

/** Descarga la portada, porque su dirección vence. */
export async function downloadGcdCover(url: string): Promise<Buffer | null> {
  return new URL(url).hostname === "files1.comics.org" ? getImage(url) : null;
}
