import { guessConsole } from "../consoles";
import type { GameOption } from "../types";
import { getJson } from "./http";

const API = "https://www.wikidata.org/w/api.php?format=json&formatversion=2";
const VIDEO_GAME = "P31=Q7889";
const [PLATFORM, RELEASED] = ["P400", "P577"];
const MAX_RESULTS = 12;

interface Claim { mainsnak?: { datavalue?: { value?: { id?: string; time?: string } } } }
interface Entity { id: string; labels?: Record<string, { value: string }>; claims?: Record<string, Claim[]> }

async function findIds(words: string): Promise<string[]> {
  const search = encodeURIComponent(`${words} haswbstatement:${VIDEO_GAME}`);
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
