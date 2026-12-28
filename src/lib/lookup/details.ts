import { rows } from "../db";
import { filmGenres, gameGenres, musicGenres, shorten } from "../genres";
import { artistName } from "../organize";
import { saveCover } from "../photos";
import type { ItemType } from "../types";
import { fillCovers, findIgdbGame, findRelease, igdbConfigured, pause, PAUSE_MS, type Wanted } from "./covers";
import { downloadGcdCover, fetchGcdDetails, GCD } from "./gcd";
import { getJson, SourceUnavailable } from "./http";
import { fetchComicDetails, metronConfigured } from "./metron";
import { fetchWork, type WorkDetails } from "./wikidata";

interface Target extends Wanted { image_url: string | null }
interface Details { genres?: string[]; artists?: string[]; publisher?: string | null; image?: string | null; jpeg?: Buffer | null; synopsis?: WorkDetails["synopsis"] }

const PER_ROUND = 12;

/** Deja en el nombre de un Blu-ray solo el de la película: "Dune: Part Two (4K Ultra HD + Blu-ray)". */
export const filmTitle = (title: string) =>
  title.replace(/\s*[([][^)\]]*[)\]]/g, " ").replace(/[\s:,+/–-]*\b(?:4k|uhd|ultra hd|blu-?ray|steelbook|dvd|digital)\b.*$/i, "").replace(/\s+/g, " ").trim() || title;

type Attempt = <T>(source: string, work: () => Promise<T>) => Promise<T | null>;

async function gameDetails(item: Target, attempt: Attempt): Promise<Details> {
  const free = await attempt("Wikidata", () => fetchWork({ ...item, type: "videogame" }));
  const igdb = igdbConfigured() ? await attempt("IGDB", () => findIgdbGame(item, (game) => Boolean(game.genres || game.themes || game.summary))) : null;
  const names = [...(free?.genres ?? []), ...(igdb?.genres ?? []).map((g) => g.name), ...(igdb?.themes ?? []).map((t) => t.name)];
  const english = igdb?.summary && igdb.url?.startsWith("https://www.igdb.com/") ? { text: shorten(igdb.summary), lang: "en" as const, url: igdb.url } : null;
  // Primero en español. En inglés, el resumen de IGDB cuenta mejor de qué trata.
  return { genres: gameGenres(names), synopsis: free?.synopsis?.lang === "es" ? free.synopsis : (english ?? free?.synopsis ?? null) };
}

async function filmDetails(item: Target, attempt: Attempt): Promise<Details> {
  const film = await attempt("Wikidata", () => fetchWork({ ...item, type: "bluray", title: filmTitle(item.title) }));
  return film ? { genres: filmGenres(film.genres), synopsis: film.synopsis } : {};
}

async function vinylDetails(item: Target, attempt: Attempt): Promise<Details> {
  const genres = await attempt("MusicBrainz", async () => {
    const release = await findRelease(item);
    const artist = release?.["artist-credit"]?.[0]?.artist?.id;
    const places = [release?.["release-group"] && `release-group/${release["release-group"].id}`, artist && `artist/${artist}`];
    // Si nadie clasificó el disco, vale el género de su artista.
    for (const place of places) {
      if (!place) continue;
      await pause(PAUSE_MS);
      const data = (await getJson(`https://musicbrainz.org/ws/2/${place}?inc=genres&fmt=json`)) as { genres?: { name: string; count?: number }[] } | null;
      const found = musicGenres((data?.genres ?? []).sort((a, b) => (b.count ?? 0) - (a.count ?? 0)).map((genre) => genre.name));
      if (found.length > 0) return found;
    }
    return [];
  });
  return { genres: genres ?? [] };
}

async function comicDetails(item: Target, attempt: Attempt): Promise<Details> {
  const free = await attempt(GCD, () => fetchGcdDetails(item));
  // La misma respuesta trae la portada, así que se aprovecha para no repetir la consulta.
  const jpeg = free?.coverUrl && !item.image_url ? await attempt(GCD, () => downloadGcdCover(free.coverUrl!)) : null;
  if (free && (free.artists.length > 0 || !metronConfigured())) return { publisher: free.publisher, artists: [...new Set(free.artists.map(artistName))], jpeg };
  const found = metronConfigured() ? await attempt("Metron", () => fetchComicDetails(item)) : null;
  return found ? { publisher: found.publisher, artists: [...new Set(found.artists.map(artistName))], image: found.variantImage, jpeg } : { publisher: free?.publisher, jpeg };
}

const FINDERS: Partial<Record<ItemType, (item: Target, attempt: Attempt) => Promise<Details>>> = {
  videogame: gameDetails, bluray: filmDetails, vinyl: vinylDetails, comic: comicDetails,
};

const configured = () => ["gcd", igdbConfigured() && "igdb", metronConfigured() && "metron"].filter(Boolean).join(",");

let working = false;

/** Completa género, sinopsis, editorial y artista de lo que aún no los tiene, incluido lo ya guardado. */
export async function fillDetails(): Promise<void> {
  if (working) return;
  working = true;
  try {
    const items = await rows<Target>(
      `UPDATE items i SET details_retry_at = now() + interval '10 minutes', details_sources = $2
       FROM (SELECT w.id, s.metron_id, s.gcd_id FROM items w LEFT JOIN series s ON s.id = w.series_id
             WHERE CASE w.type
                 WHEN 'comic' THEN w.artists = '{}' OR w.grouping IS NULL
                 WHEN 'vinyl' THEN w.genres = '{}'
                 WHEN 'videogame' THEN w.genres = '{}' OR w.synopsis IS NULL
                 WHEN 'bluray' THEN w.genres = '{}' OR w.synopsis IS NULL
                 ELSE false END
               AND (w.details_retry_at <= now() OR w.details_sources IS DISTINCT FROM $2)
             ORDER BY w.id DESC LIMIT $1) pick
       WHERE i.id = pick.id
       RETURNING i.id, i.type, i.title, i.grouping, i.barcode, i.issue_number, i.variant, i.source_url, i.image_url, pick.metron_id, pick.gcd_id`,
      [PER_ROUND, configured()],
    );
    for (const [index, item] of items.entries()) {
      if (index > 0) await pause(PAUSE_MS);
      let retry = "30 days";
      const found = await FINDERS[item.type]!(item, async (source, work) => {
        try {
          return await work();
        } catch (error) {
          if (!(error instanceof SourceUnavailable)) throw error;
          console.warn(`Datos de ${item.title}: ${source} ${error.message}`);
          retry = "6 hours";
          return null;
        }
      });
      if (found.jpeg) await saveCover(item.id, found.jpeg);
      const image = found.image?.startsWith("https://") ? found.image : null;
      await rows(
        `UPDATE items SET
           genres = CASE WHEN genres = '{}' THEN $2::text[] ELSE genres END,
           artists = CASE WHEN artists = '{}' THEN $3::text[] ELSE artists END,
           grouping = coalesce(grouping, $4), image_url = coalesce(image_url, $5),
           synopsis_lang = CASE WHEN synopsis IS NULL THEN $7 ELSE synopsis_lang END,
           synopsis_url = CASE WHEN synopsis IS NULL THEN $8 ELSE synopsis_url END,
           synopsis = coalesce(synopsis, $6), details_retry_at = now() + $9::interval
         WHERE id = $1`,
        [item.id, found.genres ?? [], found.artists ?? [], found.publisher ?? null, image, found.synopsis?.text ?? null, found.synopsis?.lang ?? null, found.synopsis?.url ?? null, retry],
      );
    }
  } catch (error) {
    console.warn("Datos pendientes:", error);
  } finally {
    working = false;
  }
}

/** Todo lo que se completa solo. Va en serie porque ambas partes consultan MusicBrainz, que admite una consulta por segundo. */
export async function enrich(): Promise<void> {
  await fillDetails();
  await fillCovers();
}
