import { parseBarcode } from "../barcode";
import { guessConsole } from "../consoles";
import { rows } from "../db";
import { normalizeIssue } from "../issues";
import { saveCover } from "../photos";
import type { ItemType } from "../types";
import { downloadGcdCover, fetchGcdDetails } from "./gcd";
import { getJson, postJson, SourcePending, SourceUnavailable } from "./http";
import { fetchIssueImage, metronConfigured } from "./metron";
import { plain } from "./names";
import { lookupStores, UNCONFIRMED } from "./products";

export interface Wanted {
  id: number;
  type: ItemType;
  title: string;
  grouping: string | null;
  barcode: string | null;
  issue_number: string | null;
  variant: string;
  metron_id: number | null;
  gcd_id: number | null;
  source_url: string | null;
}

const PER_ROUND = 4;
export const PAUSE_MS = 1100; // MusicBrainz admite una consulta por segundo.

// Juegos: IGDB, gratuita para uso no comercial.
interface IgdbGame {
  name: string; url?: string; summary?: string;
  cover?: { image_id?: string }; platforms?: { name: string }[]; genres?: { name: string }[]; themes?: { name: string }[];
}
let igdbToken: { value: string; expires: number } | null = null;
export const igdbConfigured = () => Boolean(process.env.TWITCH_CLIENT_ID && process.env.TWITCH_CLIENT_SECRET);

async function igdbAuth(): Promise<string> {
  if (igdbToken && igdbToken.expires > Date.now()) return igdbToken.value;
  const form = new URLSearchParams({ client_id: process.env.TWITCH_CLIENT_ID!, client_secret: process.env.TWITCH_CLIENT_SECRET!, grant_type: "client_credentials" });
  const data = (await postJson("https://id.twitch.tv/oauth2/token", form)) as { access_token?: string; expires_in?: number } | null;
  if (!data?.access_token) throw new SourceUnavailable("rechazó la clave de acceso");
  igdbToken = { value: data.access_token, expires: Date.now() + ((data.expires_in ?? 3600) - 300) * 1000 };
  return igdbToken.value;
}

/** El juego de IGDB con el mismo nombre y consola que además cumple `useful`. */
export async function findIgdbGame(item: Pick<Wanted, "title" | "grouping">, useful: (game: IgdbGame) => boolean): Promise<IgdbGame | null> {
  const words = item.title.replace(/["\\;]/g, " ");
  let games: IgdbGame[] | null;
  try {
    games = (await postJson("https://api.igdb.com/v4/games", `search "${words}"; fields name,url,summary,cover.image_id,platforms.name,genres.name,themes.name; limit 30;`, {
      "Client-ID": process.env.TWITCH_CLIENT_ID!, Authorization: `Bearer ${await igdbAuth()}`,
    })) as IgdbGame[] | null;
  } catch (error) {
    igdbToken = null; // Pudo vencer o haberse revocado: el siguiente intento pide otra.
    throw error;
  }
  // Los datos de otro juego son peores que ninguno: el nombre debe coincidir y, si se sabe, también la consola.
  const console = item.grouping && (guessConsole(item.grouping) ?? item.grouping);
  return (games ?? []).find((game) =>
    useful(game) && plain(game.name) === plain(item.title)
    && (!console || (game.platforms ?? []).some((platform) => guessConsole(platform.name) === console || platform.name === console))) ?? null;
}

export async function gameCover(item: Pick<Wanted, "title" | "grouping">): Promise<string | null> {
  const match = await findIgdbGame(item, (game) => Boolean(game.cover?.image_id));
  return match ? `https://images.igdb.com/igdb/image/upload/t_720p/${encodeURIComponent(match.cover!.image_id!)}.jpg` : null;
}

// Vinilos: MusicBrainz identifica el disco y Cover Art Archive da la portada. No piden clave.
interface MbRelease { score?: number; title: string; "release-group"?: { id: string }; "artist-credit"?: { artist?: { id: string } }[] }

export async function findRelease(item: Pick<Wanted, "title" | "grouping" | "barcode">): Promise<MbRelease | undefined> {
  const search = async (query: string) =>
    ((await getJson(`https://musicbrainz.org/ws/2/release/?fmt=json&limit=5&query=${encodeURIComponent(query)}`)) as { releases?: MbRelease[] } | null)?.releases ?? [];
  const code = item.barcode && parseBarcode(item.barcode)?.main;
  let release = code ? (await search(`barcode:${code} OR barcode:${code.replace(/^0/, "")} OR barcode:0${code}`))[0] : undefined;
  if (!release && item.grouping) {
    const quoted = (text: string) => `"${text.replace(/["\\]/g, " ")}"`;
    await pause(PAUSE_MS);
    release = (await search(`release:${quoted(item.title)} AND artist:${quoted(item.grouping)}`)).find((r) => plain(r.title) === plain(item.title));
  }
  return release;
}

export async function vinylCover(item: Pick<Wanted, "title" | "grouping" | "barcode">): Promise<string | null> {
  const group = (await findRelease(item))?.["release-group"]?.id;
  if (!group) return null;
  const art = (await getJson(`https://coverartarchive.org/release-group/${group}`)) as { images?: { front?: boolean }[] } | null;
  return art?.images?.some((image) => image.front) ? `https://coverartarchive.org/release-group/${group}/front-500` : null;
}

async function gcdCover(item: Wanted): Promise<Buffer | null> {
  const url = (await fetchGcdDetails(item))?.coverUrl;
  return url ? downloadGcdCover(url) : null;
}

async function comicCover(item: Wanted): Promise<string | null> {
  // De una variante solo se conoce la portada principal, que no es la suya.
  if (!item.metron_id || !item.issue_number || item.variant) return null;
  return fetchIssueImage(item.metron_id, normalizeIssue(item.issue_number));
}

export async function storeCover(item: Pick<Wanted, "barcode" | "type">): Promise<string | null> {
  const barcode = item.barcode && parseBarcode(item.barcode);
  // Aquí nadie revisa el resultado: un código sin confirmar podría traer la foto de otro producto.
  return barcode ? (await lookupStores(barcode, item.type)).find((found) => found.imageUrl && found.note !== UNCONFIRMED)?.imageUrl ?? null : null;
}

/** Solo las fuentes configuradas. Dan una dirección que se conserva, o la imagen si su dirección vence. Al agregar una clave la lista cambia y todo se vuelve a intentar. */
function sourcesFor(type: ItemType): { name: string; run: (item: Wanted) => Promise<string | Buffer | null> }[] {
  if (type === "comic") return [{ name: "gcd", run: gcdCover }, ...(metronConfigured() ? [{ name: "metron", run: comicCover }] : [])];
  const stores = process.env.RETAILERAPI_KEY ? [{ name: "tiendas", run: storeCover }] : [];
  if (type === "vinyl") return [{ name: "musicbrainz", run: vinylCover }, ...stores];
  if (type === "videogame" && igdbConfigured()) return [{ name: "igdb", run: gameCover }, ...stores];
  return stores;
}

export const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const configured = () => ["gcd", igdbConfigured() && "igdb", metronConfigured() && "metron", process.env.RETAILERAPI_KEY && "tiendas"].filter(Boolean).join(",");

async function findCover(item: Wanted): Promise<{ url: string | null; jpeg?: Buffer; retry: string }> {
  let retry = "30 days";
  for (const source of sourcesFor(item.type)) {
    try {
      const url = await source.run(item);
      if (Buffer.isBuffer(url)) return { url: null, jpeg: url, retry };
      if (url?.startsWith("https://")) return { url, retry };
    } catch (error) {
      if (error instanceof SourcePending) retry = "2 minutes";
      else if (error instanceof SourceUnavailable) {
        console.warn(`Portada de ${item.title}: ${source.name} ${error.message}`);
        retry = "6 hours";
      } else throw error;
    }
  }
  return { url: null, retry };
}

let working = false;

/** Busca la portada de unos pocos artículos que no tienen imagen. Se llama después de responder, nunca antes. */
export async function fillCovers(): Promise<void> {
  if (working) return;
  working = true;
  try {
    // Aparta los artículos antes de buscar, para que dos visitas seguidas no gasten doble cupo.
    const items = await rows<Wanted>(
      `UPDATE items i SET cover_retry_at = now() + interval '10 minutes', cover_sources = $2
       FROM (SELECT w.id, s.metron_id, s.gcd_id FROM items w LEFT JOIN series s ON s.id = w.series_id
             WHERE w.image_url IS NULL AND NOT EXISTS (SELECT 1 FROM photos WHERE item_id = w.id)
               AND (w.cover_retry_at <= now() OR w.cover_sources IS DISTINCT FROM $2)
             ORDER BY w.id DESC LIMIT $1) pick
       WHERE i.id = pick.id
       RETURNING i.id, i.type, i.title, i.grouping, i.barcode, i.issue_number, i.variant, i.source_url, pick.metron_id, pick.gcd_id`,
      [PER_ROUND, configured()],
    );
    for (const [index, item] of items.entries()) {
      if (index > 0) await pause(PAUSE_MS);
      const { url, jpeg, retry } = await findCover(item);
      if (jpeg) await saveCover(item.id, jpeg);
      await rows("UPDATE items SET image_url = coalesce(image_url, $2), cover_retry_at = now() + $3::interval WHERE id = $1", [item.id, url, retry]);
    }
  } catch (error) {
    console.warn("Portadas pendientes:", error);
  } finally {
    working = false;
  }
}
