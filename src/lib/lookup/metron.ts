import type { Barcode } from "../barcode";
import { normalizeIssue } from "../issues";
import type { Candidate } from "../types";
import { getJson, SourceUnavailable } from "./http";

const BASE = "https://metron.cloud/api";
const MAX_PAGES = 15;

interface Page<T> { results: T[]; next: string | null }
interface MetronIssue {
  id: number;
  number: string;
  cover_date: string;
  image: string | null;
  series: { id?: number; name: string; volume: number; year_began: number };
}
interface MetronSeries { id: number; series: string; year_began: number; volume: number; issue_count: number }

export interface SeriesOption { metronId: number; name: string; yearBegan: number; volume: number; issueCount: number }

export const metronConfigured = () => Boolean(process.env.METRON_TOKEN);

async function get<T>(url: string): Promise<Page<T>> {
  if (!metronConfigured()) throw new SourceUnavailable("no tiene clave configurada");
  const data = await getJson(url, { Authorization: `Bearer ${process.env.METRON_TOKEN}` });
  return (data as Page<T> | null) ?? { results: [], next: null };
}

function toCandidate(issue: MetronIssue, barcode: string, note: string | null): Candidate {
  return {
    type: "comic",
    title: `${issue.series.name} #${issue.number}`,
    grouping: null,
    year: issue.cover_date ? Number(issue.cover_date.slice(0, 4)) : null,
    barcode,
    imageUrl: issue.image,
    source: "metron",
    sourceUrl: `https://metron.cloud/issue/${issue.id}/`,
    variant: "",
    note,
    series: { name: issue.series.name, yearBegan: issue.series.year_began, volume: issue.series.volume, metronId: issue.series.id ?? null },
    issueNumber: issue.number,
  };
}

export async function lookupComic(barcode: Barcode): Promise<Candidate[]> {
  const search = (upc: string) => get<MetronIssue>(`${BASE}/issue/?upc=${upc}`);
  const exact = await search(barcode.code);
  if (exact.results.length > 0) return exact.results.map((issue) => toCandidate(issue, barcode.code, null));

  // Los dos últimos dígitos son portada e impresión: se busca la portada principal del mismo número.
  const main = barcode.main + barcode.addon.slice(0, 3) + "11";
  if (main === barcode.code) return [];
  const regular = await search(main);
  const note = `Es otra portada o reimpresión (código ${barcode.addon.slice(3)}). Escribe cuál es en "Variante".`;
  return regular.results.map((issue) => ({
    ...toCandidate(issue, barcode.code, note),
    // La imagen disponible es de la portada principal, no de esta.
    imageUrl: null,
    variant: `Portada ${barcode.addon.charAt(3)}, impresión ${barcode.addon.charAt(4)}`,
  }));
}

export async function searchSeries(name: string): Promise<SeriesOption[]> {
  const page = await get<MetronSeries>(`${BASE}/series/?name=${encodeURIComponent(name)}`);
  return page.results.map((s) => ({
    metronId: s.id,
    // Metron agrega el año al nombre, por ejemplo "Batman (2016)".
    name: s.series.replace(/\s*\(\d{4}\)$/, ""),
    yearBegan: s.year_began,
    volume: s.volume,
    issueCount: s.issue_count,
  }));
}

/** Recorre las páginas de la lista de números de una serie. */
async function* issuePages(metronId: number): AsyncGenerator<MetronIssue[]> {
  let url: string | null = `${BASE}/series/${metronId}/issue_list/`;
  for (let page = 0; url; page++) {
    // Una lista a medias marcaría como completas tiradas que no lo están.
    if (page === MAX_PAGES) throw new SourceUnavailable("tiene demasiados números en esta serie para traerlos de una vez");
    const current: Page<MetronIssue> = await get<MetronIssue>(url);
    yield current.results;
    // La clave viaja en cada petición: solo se siguen enlaces del propio Metron.
    if (current.next && !current.next.startsWith(`${BASE}/`)) throw new SourceUnavailable("envió un enlace inesperado");
    url = current.next;
  }
}

export async function fetchSeriesIssues(metronId: number): Promise<{ number: string; coverDate: string | null }[]> {
  const issues: { number: string; coverDate: string | null }[] = [];
  for await (const page of issuePages(metronId)) issues.push(...page.map((issue) => ({ number: issue.number, coverDate: issue.cover_date || null })));
  return issues;
}

interface MetronDetail {
  publisher?: { name: string } | null;
  credits?: { creator: string; role: { name: string }[] }[];
  variants?: { name: string; upc?: string; image?: string | null }[];
}
export interface ComicDetails { publisher: string | null; artists: string[]; variantImage: string | null }

/** Palabras del nombre de una variante que no son su artista: "Cover B Artgerm Cardstock Variant (1:25)". */
const VARIANT_NOISE = /\([^)]*\)|\b1:\d+\b|\b(?:cover|portada) [a-z0-9]{1,2}\b|\b(?:covers?|portadas?|variants?|variantes?|cardstock|card stock|foil|virgin|incentive|retailer|exclusive|connecting|wraparound|edition|main|regular|standard|open to order|trade dress|(?:\w+ )?print(?:ing)?|impresi[oó]n \d+|ratio|blank|sketch|homage|by|por|de|and|y)\b|[^\p{L}\s.'’-]/giu;
const nameWords = (name: string): string[] => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** El artista que menciona el nombre de la variante, solo si Metron lo conoce como creador. */
async function artistInVariant(name: string): Promise<string | null> {
  const guess = name.replace(VARIANT_NOISE, " ").replace(/\s+/g, " ").trim();
  const words = nameWords(guess);
  if (guess.length < 4 || words.length > 4) return null;
  // Metron busca por texto continuo: se pregunta por la palabra más larga y se comparan todas.
  const longest = words.reduce((a, b) => (b.length > a.length ? b : a));
  const known = (await get<{ name: string }>(`${BASE}/creator/?name=${encodeURIComponent(longest)}`)).results
    .filter((creator) => words.every((word) => nameWords(creator.name).includes(word)));
  const exact = known.filter((creator) => nameWords(creator.name).length === words.length);
  return (exact[0] ?? (known.length === 1 ? known[0] : undefined))?.name ?? null;
}

async function findIssueId(item: { source_url: string | null; barcode: string | null; metron_id: number | null; issue_number: string | null }): Promise<number | null> {
  const known = /^https:\/\/metron\.cloud\/issue\/(\d+)\/$/.exec(item.source_url ?? "");
  if (known) return Number(known[1]);
  if (item.barcode?.length === 17) {
    for (const upc of new Set([item.barcode, `${item.barcode.slice(0, 15)}11`])) {
      const [found] = (await get<MetronIssue>(`${BASE}/issue/?upc=${upc}`)).results;
      if (found) return found.id;
    }
  }
  if (!item.metron_id || !item.issue_number) return null;
  for await (const page of issuePages(item.metron_id)) {
    const found = page.find((issue) => normalizeIssue(issue.number) === item.issue_number);
    if (found) return found.id;
  }
  return null;
}

/** Editorial y artista de portada. De una variante nunca se devuelve el artista de la portada principal. */
export async function fetchComicDetails(item: Parameters<typeof findIssueId>[0] & { variant: string }): Promise<ComicDetails | null> {
  const id = await findIssueId(item);
  if (id === null) return null;
  const detail = (await getJson(`${BASE}/issue/${id}/`, { Authorization: `Bearer ${process.env.METRON_TOKEN}` })) as MetronDetail | null;
  if (!detail) return null;
  const variant = item.barcode ? detail.variants?.find(({ upc }) => upc?.replace(/\D/g, "") === item.barcode) : undefined;
  const publisher = detail.publisher?.name ?? null;
  if (variant || item.variant) {
    const artist = (variant && (await artistInVariant(variant.name))) ?? (item.variant ? await artistInVariant(item.variant) : null);
    return { publisher, artists: artist ? [artist] : [], variantImage: variant?.image ?? null };
  }
  const cover = (detail.credits ?? []).filter(({ role }) => role.some(({ name }) => name.toLowerCase() === "cover"));
  return { publisher, artists: cover.slice(0, 3).map(({ creator }) => creator), variantImage: null };
}

/** Portada principal de un número. */
export async function fetchIssueImage(metronId: number, number: string): Promise<string | null> {
  for await (const page of issuePages(metronId)) {
    const found = page.find((issue) => normalizeIssue(issue.number) === number);
    if (found) return found.image;
  }
  return null;
}
