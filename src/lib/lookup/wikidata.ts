import { guessConsole } from "../consoles";
import { shorten } from "../genres";
import type { GameOption } from "../types";
import { getJson } from "./http";
import { plain } from "./names";

const API = "https://www.wikidata.org/w/api.php?format=json&formatversion=2";
const VIDEO_GAME = "P31=Q7889";
const FILM = "P31=Q11424";
const [PLATFORM, RELEASED, GENRE] = ["P400", "P577", "P136"];
const MAX_RESULTS = 12;

interface Claim { mainsnak?: { datavalue?: { value?: { id?: string; time?: string } } } }
interface Entity { id: string; labels?: Record<string, { value: string }>; claims?: Record<string, Claim[]>; aliases?: Record<string, { value: string }[]>; sitelinks?: Record<string, { title: string }> }

async function findIds(words: string, kind = VIDEO_GAME): Promise<string[]> {
  const search = encodeURIComponent(`${words} haswbstatement:${kind}`);
  const data = await getJson(`${API}&action=query&list=search&srnamespace=0&srlimit=${MAX_RESULTS}&srsearch=${search}`);
  return ((data as { query?: { search?: { title: string }[] } } | null)?.query?.search ?? []).map((r) => r.title);
}

async function entities(ids: string[], props: string): Promise<Map<string, Entity>> {
  if (ids.length === 0) return new Map();
  const data = await getJson(`${API}&action=wbgetentities&languages=en|mul|es&props=${props}&ids=${ids.join("|")}`);
  return new Map(Object.entries((data as { entities?: Record<string, Entity> } | null)?.entities ?? {}));
}

const labelOf = (entity?: Entity) => entity?.labels?.en?.value ?? entity?.labels?.mul?.value ?? entity?.labels?.es?.value ?? null;
const values = (entity: Entity, property: string) => (entity.claims?.[property] ?? []).flatMap((claim) => claim.mainsnak?.datavalue?.value ?? []);

/** Busca juegos por nombre en Wikidata: datos libres, sin clave, con consolas de todas las generaciones. */
export async function searchGames(name: string): Promise<GameOption[]> {
  // Los signos son operadores del buscador, y "FC27" suele estar escrito "FC 27".
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
  if (!words) return [];
  let ids = await findIds(words);
  const spaced = words.replace(/(\p{L})(\p{N})/gu, "$1 $2");
  if (ids.length === 0 && spaced !== words) ids = await findIds(spaced);

  const games = await entities(ids, "labels|claims");
  const platformIds = new Set([...games.values()].flatMap((game) => values(game, PLATFORM).flatMap((v) => v.id ?? [])));
  const platforms = await entities([...platformIds].slice(0, 50), "labels");

  return ids.flatMap((id) => {
    const game = games.get(id);
    const title = labelOf(game);
    if (!game || !title) return [];
    const consoles = values(game, PLATFORM).flatMap((v) => guessConsole(labelOf(platforms.get(v.id ?? "")) ?? "") ?? []);
    const years = values(game, RELEASED).flatMap((v) => Number(v.time?.slice(1, 5)) || []);
    return [{ title, year: years.length > 0 ? Math.min(...years) : null, consoles: [...new Set(consoles)], sourceUrl: `https://www.wikidata.org/wiki/${id}` }];
  });
}

export interface WorkDetails { genres: string[]; synopsis: { text: string; lang: "es" | "en"; url: string } | null }

/** De qué trata, según Wikipedia: el comienzo del argumento o, si no hay, la introducción. */
async function readWikipedia(lang: "es" | "en", title: string): Promise<WorkDetails["synopsis"]> {
  const data = await getJson(`https://${lang}.wikipedia.org/w/api.php?format=json&formatversion=2&action=query&prop=extracts&explaintext=1&exsectionformat=wiki&redirects=1&titles=${encodeURIComponent(title)}`);
  const extract = (data as { query?: { pages?: { extract?: string }[] } } | null)?.query?.pages?.[0]?.extract ?? "";
  const plot = /^==+ *(?:argumento|sinopsis|trama|premisa|plot|premise|synopsis)[^=\n]*==+\s*\n([^=\n].{80,})/im.exec(extract)?.[1];
  const text = shorten(plot ?? extract.split(/\n+/).find((line) => line.length > 40 && !line.startsWith("=")) ?? "");
  return text ? { text, lang, url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}` } : null;
}

/** Género y sinopsis de un juego o una película. Exige el mismo nombre y, en juegos, la misma consola. */
export async function fetchWork(item: { type: "videogame" | "bluray"; title: string; grouping: string | null; source_url: string | null }): Promise<WorkDetails | null> {
  const known = /^https:\/\/www\.wikidata\.org\/wiki\/(Q\d+)$/.exec(item.source_url ?? "")?.[1];
  const words = item.title.replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
  const ids = known ? [known] : words ? await findIds(words, item.type === "videogame" ? VIDEO_GAME : FILM) : [];
  const found = await entities(ids, "labels|aliases|claims|sitelinks");
  const platformIds = [...new Set([...found.values()].flatMap((work) => values(work, PLATFORM).flatMap((v) => v.id ?? [])))];
  const console = item.type === "videogame" && item.grouping ? guessConsole(item.grouping) : null;
  const platforms = !known && console ? await entities(platformIds.slice(0, 50), "labels") : new Map<string, Entity>();

  const names = (work: Entity) => [...Object.values(work.labels ?? {}), ...Object.values(work.aliases ?? {}).flat()].map(({ value }) => plain(value));
  const matches = ids.flatMap((id) => found.get(id) ?? []).filter((work) => known || names(work).includes(plain(item.title)));
  const sameConsole = matches.filter((work) => values(work, PLATFORM).some((v) => guessConsole(labelOf(platforms.get(v.id ?? "")) ?? "") === console));
  // Sin consola que confirme cuál es, dos obras con el mismo nombre no se distinguen.
  const undecided = console ? matches.filter((work) => values(work, PLATFORM).length === 0) : matches;
  const work = known ? matches[0] : (console && sameConsole[0]) || (undecided.length === 1 ? undecided[0] : undefined);
  if (!work) return null;

  const labels = await entities(values(work, GENRE).flatMap((v) => v.id ?? []).slice(0, 20), "labels");
  const { eswiki, enwiki } = work.sitelinks ?? {};
  const synopsis = (eswiki && (await readWikipedia("es", eswiki.title))) || (enwiki && (await readWikipedia("en", enwiki.title))) || null;
  return { genres: [...labels.values()].flatMap((genre) => labelOf(genre) ?? []), synopsis };
}
